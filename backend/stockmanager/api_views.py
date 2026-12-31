from django.contrib.auth import login, logout
from django.core.management import call_command
from django.db import transaction
from django.db.models import Count, DecimalField, ExpressionWrapper, F, Q, Sum
from decimal import Decimal, InvalidOperation
from datetime import datetime, time, timedelta
from django.utils import timezone
from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_date, parse_datetime
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response

from .api_serializers import (
    ActivityLogSerializer,
    CentralInboundTransferSerializer,
    CentralStockTransferSerializer,
    CentralWarehouseMovementSerializer,
    CentralWarehouseReceiptSerializer,
    CentralWarehouseStockSerializer,
    AlertNotificationSerializer,
    BusinessSettingsSerializer,
    CashMovementSerializer,
    CashSessionSerializer,
    CustomerSerializer,
    ExpenseCategorySerializer,
    ExpenseSerializer,
    InventoryCountSerializer,
    LoginSerializer,
    PaymentSerializer,
    ProductCategorySerializer,
    ProductSerializer,
    PurchaseItemSerializer,
    PurchaseSerializer,
    SaleItemSerializer,
    SaleSerializer,
    StockMovementSerializer,
    StockTransferSerializer,
    StoreProductSerializer,
    StoreSerializer,
    SupplierSerializer,
    UserSerializer,
    UserStoreSerializer,
)
from .models import (
    ActivityLog,
    CentralInboundTransfer,
    CentralInboundTransferItem,
    CentralStockTransfer,
    CentralStockTransferItem,
    CentralWarehouse,
    CentralWarehouseMovement,
    CentralWarehouseReceipt,
    CentralWarehouseReceiptItem,
    CentralWarehouseStock,
    AlertNotification,
    BusinessSettings,
    CashMovement,
    CashSession,
    Customer,
    DocumentSequence,
    Expense,
    ExpenseCategory,
    InventoryCount,
    InventoryCountLine,
    Payment,
    Product,
    ProductCategory,
    Purchase,
    PurchaseItem,
    Sale,
    SaleItem,
    StockMovement,
    StockTransfer,
    StockTransferItem,
    Store,
    StoreProduct,
    Supplier,
    User,
    UserStore,
)


def next_document_number(store, document_type, prefix):
    sequence, _ = DocumentSequence.objects.select_for_update().get_or_create(
        store=store,
        document_type=document_type,
        defaults={"next_number": 1},
    )
    number = sequence.next_number
    sequence.next_number += 1
    sequence.save(update_fields=["next_number"])
    return f"{prefix}-{number:06d}"


def can_manage_stock(user, *stores, permission="stock_adjust"):
    if user.role == User.Role.OWNER:
        return True
    if not (
        user.has_perm("stockmanager.stock_manage")
        or user.has_perm(f"stockmanager.{permission}")
    ):
        return False
    assigned_store_ids = set(user.store_assignments.values_list("store_id", flat=True))
    return bool(assigned_store_ids) and all(store.pk in assigned_store_ids for store in stores)


def any_permission(*codenames):
    return tuple((codename,) for codename in codenames)


def user_can_access_store(user, store):
    return user.role == User.Role.OWNER or user.store_assignments.filter(store_id=getattr(store, "pk", store)).exists()


def parse_store_date(value, field_name, *, end_of_day=False):
    # Django's parse_datetime also accepts date-only values as midnight. Parse
    # those first so an inclusive `to=YYYY-MM-DD` covers the entire day.
    parsed_date = parse_date(value)
    if parsed_date is not None and len(value) == 10:
        parsed = datetime.combine(parsed_date, time.max if end_of_day else time.min)
    else:
        parsed = parse_datetime(value)
    if parsed is None:
        raise ValidationError({field_name: "Date invalide (AAAA-MM-JJ ou ISO 8601)."})
    if timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed)
    return parsed


def synchronize_user_alerts(user):
    """Create, refresh, and resolve alerts for the stores visible to this user."""
    if user.role == User.Role.OWNER:
        store_ids = list(Store.objects.filter(status="active").values_list("id", flat=True))
    else:
        store_ids = list(Store.objects.filter(
            status="active",
            user_assignments__user=user,
        ).values_list("id", flat=True))
    now = timezone.now()
    alerts = []

    low_stock_rows = StoreProduct.objects.select_related("store", "product").filter(
        store_id__in=store_ids,
        store__status="active",
        is_active=True,
        product__status="active",
        on_hand_quantity__lte=F("reorder_level"),
    )
    for stock in low_stock_rows:
        alerts.append({
            "key": f"low-stock:{stock.store_id}:{stock.product_id}",
            "store_id": stock.store_id,
            "type": AlertNotification.AlertType.LOW_STOCK,
            "title": f"Stock faible : {stock.product.name}",
            "detail": (
                f"Il reste {stock.on_hand_quantity} {stock.product.unit}. "
                f"Le seuil de réapprovisionnement est {stock.reorder_level}."
            ),
        })

    overdue_sales = list(Sale.objects.select_related("store", "customer").filter(
        store_id__in=store_ids,
        store__status="active",
        status=Sale.Status.COMPLETED,
        credit_status__in=(Sale.CreditStatus.OPEN, Sale.CreditStatus.DISPUTED),
        due_at__isnull=False,
        due_at__lt=now,
    ).values(
        "id", "store_id", "sale_number", "due_at", "total_amount", "customer__name",
    ))
    if overdue_sales:
        sale_ids = [sale["id"] for sale in overdue_sales]
        paid_by_sale = {
            row["sale_id"]: row["paid"] or Decimal("0")
            for row in Payment.objects.filter(
                sale_id__in=sale_ids,
                status=Payment.Status.CONFIRMED,
                direction=Payment.Direction.IN,
            ).values("sale_id").annotate(paid=Sum("amount"))
        }
        for sale in overdue_sales:
            remaining = Decimal(sale["total_amount"]) - paid_by_sale.get(sale["id"], Decimal("0"))
            if remaining <= 0:
                continue
            customer = sale["customer__name"] or "Client comptoir"
            remaining_label = f"{remaining:,.0f}".replace(",", "\u202f")
            alerts.append({
                "key": f"overdue-credit:{sale['store_id']}:{sale['id']}",
                "store_id": sale["store_id"],
                "type": AlertNotification.AlertType.OVERDUE_CREDIT,
                "title": f"Créance en retard : {sale['sale_number']}",
                "detail": (
                    f"{customer} — solde de {remaining_label} Ar, "
                    f"échéance du {timezone.localtime(sale['due_at']):%d/%m/%Y}."
                ),
            })

    stale_sessions = CashSession.objects.filter(
        store_id__in=store_ids,
        store__status="active",
        status=CashSession.Status.OPEN,
        opened_at__lte=now - timedelta(hours=24),
    ).values("id", "store_id", "opened_at")
    for session in stale_sessions:
        alerts.append({
            "key": f"open-cash-session:{session['store_id']}:{session['id']}",
            "store_id": session["store_id"],
            "type": AlertNotification.AlertType.OPEN_CASH_SESSION,
            "title": "Session de caisse ouverte depuis plus de 24 h",
            "detail": f"Session #{session['id']} ouverte le {timezone.localtime(session['opened_at']):%d/%m/%Y à %H:%M}.",
        })

    current_keys = set()
    for alert in alerts:
        current_keys.add(alert["key"])
        notification, created = AlertNotification.objects.get_or_create(
            recipient=user,
            alert_key=alert["key"],
            defaults={
                "store_id": alert["store_id"],
                "alert_type": alert["type"],
                "title": alert["title"],
                "detail": alert["detail"],
            },
        )
        changed_fields = []
        for field, value in (
            ("store_id", alert["store_id"]),
            ("alert_type", alert["type"]),
            ("title", alert["title"]),
            ("detail", alert["detail"]),
        ):
            if getattr(notification, field) != value:
                setattr(notification, field, value)
                changed_fields.append(field)
        if not notification.is_active:
            notification.is_active = True
            notification.is_read = False
            notification.resolved_at = None
            changed_fields.extend(("is_active", "is_read", "resolved_at"))
        if changed_fields and not created:
            notification.save(update_fields=(*set(changed_fields), "updated_at"))

    active_notifications = AlertNotification.objects.filter(
        recipient=user,
        store_id__in=store_ids,
        is_active=True,
    )
    if current_keys:
        active_notifications = active_notifications.exclude(alert_key__in=current_keys)
    active_notifications.update(is_active=False, resolved_at=now, updated_at=now)


@api_view(["POST"])
@permission_classes([AllowAny])
def token_login(request):
    serializer = LoginSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    user = serializer.validated_data["user"]
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": donnees_utilisateur_authentifie(user)})


def donnees_utilisateur_authentifie(user):
    donnees = UserSerializer(user).data
    entreprise = BusinessSettings.objects.filter(pk=1).only("name").first()
    donnees["company_name"] = entreprise.name if entreprise else "StockManager"
    return donnees


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def token_logout(request):
    Token.objects.filter(user=request.user).delete()
    logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def reset_application_data(request):
    if request.user.role != User.Role.OWNER:
        raise PermissionDenied("Seul le propriétaire peut réinitialiser l’application.")

    owner = request.user
    owner_data = {
        "id": owner.id,
        "password": owner.password,
        "last_login": owner.last_login,
        "full_name": owner.full_name,
        "email": owner.email,
        "phone": owner.phone,
        "role": owner.role,
        "status": owner.status,
        "discount_limit_percent": owner.discount_limit_percent,
    }
    token_key = getattr(request.auth, "key", None)

    call_command("flush", interactive=False, verbosity=0)

    preserved_owner = User.objects.create(**owner_data)
    if token_key:
        Token.objects.create(key=token_key, user=preserved_owner)
    else:
        Token.objects.create(user=preserved_owner)

    return Response({"preserved_user": preserved_owner.email})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def current_user(request):
    return Response(donnees_utilisateur_authentifie(request.user))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def store_report_summary(request):
    can_view_sales = request.user.role == User.Role.OWNER or request.user.has_perm("stockmanager.reports_view") or request.user.has_perm("stockmanager.reports_sales_view")
    can_view_stock = request.user.role == User.Role.OWNER or request.user.has_perm("stockmanager.reports_view") or request.user.has_perm("stockmanager.reports_stock_view")
    can_view_financial = request.user.role == User.Role.OWNER or request.user.has_perm("stockmanager.reports_view") or request.user.has_perm("stockmanager.reports_financial_view")
    can_view_costs = request.user.role == User.Role.OWNER or request.user.has_perm("stockmanager.view_purchase_costs")
    if not (can_view_sales or can_view_stock or can_view_financial):
        raise PermissionDenied("Permission requise : consultation des rapports.")

    stores = Store.objects.all().order_by("name")
    if request.user.role != User.Role.OWNER:
        stores = stores.filter(pk__in=request.user.store_assignments.values_list("store_id", flat=True))
    requested_store = request.query_params.get("store")
    if requested_store:
        try:
            requested_store = int(requested_store)
        except (TypeError, ValueError):
            raise ValidationError({"store": "Identifiant de magasin invalide."})
        if request.user.role != User.Role.OWNER and not request.user.store_assignments.filter(store_id=requested_store).exists():
            raise PermissionDenied("Vous n’avez pas accès à ce magasin.")
        stores = stores.filter(pk=requested_store)

    start = request.query_params.get("from")
    end = request.query_params.get("to")
    start_at = parse_store_date(start, "from") if start else None
    end_at = parse_store_date(end, "to", end_of_day=True) if end else None
    rows = []
    for store in stores:
        sales = Sale.objects.filter(store=store, status=Sale.Status.COMPLETED)
        purchases = Purchase.objects.filter(store=store, status=Purchase.Status.RECEIVED)
        expenses = Expense.objects.filter(store=store, status__in=(Expense.Status.APPROVED, Expense.Status.PAID))
        if start_at:
            sales = sales.filter(sold_at__gte=start_at)
            purchases = purchases.filter(ordered_at__gte=start_at)
            expenses = expenses.filter(occurred_at__gte=start_at)
        if end_at:
            sales = sales.filter(sold_at__lte=end_at)
            purchases = purchases.filter(ordered_at__lte=end_at)
            expenses = expenses.filter(occurred_at__lte=end_at)

        sales_totals = sales.aggregate(count=Count("id"), revenue=Sum("total_amount"))
        sale_cost = SaleItem.objects.filter(sale__in=sales).aggregate(
            total=Sum(ExpressionWrapper(
                F("unit_cost_snapshot") * F("quantity"),
                output_field=DecimalField(max_digits=38, decimal_places=3),
            )),
        )["total"] or Decimal("0")
        purchase_total = purchases.aggregate(total=Sum("total_amount"))["total"] or Decimal("0")
        expense_total = expenses.aggregate(total=Sum("amount"))["total"] or Decimal("0")
        stock = StoreProduct.objects.filter(store=store, is_active=True)
        stock_value = stock.aggregate(total=Sum(ExpressionWrapper(
            F("on_hand_quantity") * F("average_cost"),
            output_field=DecimalField(max_digits=38, decimal_places=3),
        )))["total"] or Decimal("0")
        row = {
            "store_id": store.pk,
            "store_name": store.name,
        }
        if can_view_sales:
            row.update({
                "sales_count": sales_totals["count"],
                "revenue": sales_totals["revenue"] or Decimal("0"),
            })
            if can_view_costs:
                row["profit"] = (sales_totals["revenue"] or Decimal("0")) - sale_cost
        if can_view_financial:
            row.update({"expenses": expense_total, "purchases": purchase_total})
        if can_view_stock:
            row["stock_products"] = stock.filter(on_hand_quantity__gt=0).count()
            if can_view_costs:
                row["stock_value"] = stock_value
        rows.append(row)

    totals = {}
    if can_view_sales:
        totals.update({
            "sales_count": sum(row["sales_count"] for row in rows),
            "revenue": sum((row["revenue"] for row in rows), Decimal("0")),
        })
        if can_view_costs:
            totals["profit"] = sum((row["profit"] for row in rows), Decimal("0"))
    if can_view_financial:
        totals.update({
            "expenses": sum((row["expenses"] for row in rows), Decimal("0")),
            "purchases": sum((row["purchases"] for row in rows), Decimal("0")),
        })
    if can_view_stock:
        totals["stock_products"] = sum(row["stock_products"] for row in rows)
        if can_view_costs:
            totals["stock_value"] = sum((row["stock_value"] for row in rows), Decimal("0"))
    central = None
    if can_view_stock and (
        request.user.role == User.Role.OWNER
        or request.user.has_perm("stockmanager.central_stock_view")
        or request.user.has_perm("stockmanager.reports_view")
    ):
        central_warehouse = CentralWarehouse.objects.filter(pk=1).first()
        if central_warehouse:
            central_stock = CentralWarehouseStock.objects.filter(warehouse=central_warehouse)
            stock_value = central_stock.aggregate(total=Sum(ExpressionWrapper(
                F("on_hand_quantity") * F("average_cost"),
                output_field=DecimalField(max_digits=38, decimal_places=3),
            )))['total'] or Decimal("0")
            central_receipts = CentralWarehouseReceipt.objects.filter(warehouse=central_warehouse)
            if start_at:
                central_receipts = central_receipts.filter(received_at__gte=start_at)
            if end_at:
                central_receipts = central_receipts.filter(received_at__lte=end_at)
            central = {"name": central_warehouse.name}
            central.update({
                "stock_products": central_stock.filter(on_hand_quantity__gt=0).count(),
                "quantity": central_stock.aggregate(total=Sum("on_hand_quantity"))["total"] or Decimal("0"),
            })
            if can_view_financial:
                central["purchases"] = central_receipts.aggregate(total=Sum("total_amount"))["total"] or Decimal("0")
            if can_view_costs:
                central["stock_value"] = stock_value
            in_transit = CentralStockTransferItem.objects.filter(
                transfer__warehouse=central_warehouse,
                transfer__status=CentralStockTransfer.Status.IN_TRANSIT,
            ).aggregate(total=Sum(ExpressionWrapper(
                F("quantity_sent") * F("unit_cost_snapshot"),
                output_field=DecimalField(max_digits=38, decimal_places=3),
            )))['total'] or Decimal("0")
            central["in_transit_value"] = in_transit if request.user.role == User.Role.OWNER or request.user.has_perm("stockmanager.view_purchase_costs") else None
            if can_view_financial and not requested_store:
                totals["purchases"] += central["purchases"]
    return Response({"stores": rows, "totals": totals, "central_warehouse": central})


class ScopedModelViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        model = queryset.model
        assigned_ids = user.store_assignments.values_list("store_id", flat=True)
        if user.role != User.Role.OWNER:
            if model is StockTransfer:
                queryset = queryset.filter(Q(source_store_id__in=assigned_ids) | Q(destination_store_id__in=assigned_ids))
            elif any(field.name == "store" for field in model._meta.fields):
                queryset = queryset.filter(store_id__in=assigned_ids)
            elif model is SaleItem:
                queryset = queryset.filter(sale__store_id__in=assigned_ids)
            elif model is PurchaseItem:
                queryset = queryset.filter(purchase__store_id__in=assigned_ids)
            elif model is CashMovement:
                queryset = queryset.filter(cash_session__store_id__in=assigned_ids)
        store_id = self.request.query_params.get("store")
        if store_id:
            try:
                store_id = int(store_id)
            except (TypeError, ValueError):
                raise ValidationError({"store": "Identifiant de magasin invalide."})
            if user.role != User.Role.OWNER and not user.store_assignments.filter(store_id=store_id).exists():
                raise PermissionDenied("Vous n’avez pas accès à ce magasin.")
            if any(field.name == "store" for field in model._meta.fields):
                queryset = queryset.filter(store_id=store_id)
            elif model is StockTransfer:
                queryset = queryset.filter(Q(source_store_id=store_id) | Q(destination_store_id=store_id))
            elif model is SaleItem:
                queryset = queryset.filter(sale__store_id=store_id)
            elif model is PurchaseItem:
                queryset = queryset.filter(purchase__store_id=store_id)
            elif model is CashMovement:
                queryset = queryset.filter(cash_session__store_id=store_id)

        date_field = {
            Sale: "sold_at",
            Purchase: "ordered_at",
            StockMovement: "occurred_at",
            CashSession: "opened_at",
            Expense: "occurred_at",
            Payment: "paid_at",
            CashMovement: "occurred_at",
            ActivityLog: "created_at",
            InventoryCount: "started_at",
            StockTransfer: "shipped_at",
        }.get(model)
        if date_field:
            start = self.request.query_params.get("from")
            end = self.request.query_params.get("to")
            if start:
                queryset = queryset.filter(**{f"{date_field}__gte": parse_store_date(start, "from")})
            if end:
                queryset = queryset.filter(**{f"{date_field}__lte": parse_store_date(end, "to", end_of_day=True)})
        return queryset


class HasResourcePermission(BasePermission):
    """Enforce per-user Django permissions at the API boundary."""

    def has_permission(self, request, view):
        user = request.user
        if user.role == User.Role.OWNER:
            return True
        action = getattr(view, "action", "")
        groups = getattr(view, "permission_map", {})
        required = groups.get(action)
        if isinstance(view, UserViewSet) and action in ("update", "partial_update") and "status" in request.data:
            status_permission = "users_reactivate" if request.data.get("status") == User.Status.ACTIVE else "users_deactivate"
            if set(request.data.keys()) == {"status"}:
                required = any_permission(status_permission, "users_manage")
            else:
                required = (("users_update", status_permission), ("users_manage",))
        if action == "create" and isinstance(view, StockMovementViewSet):
            movement_type = request.data.get("movement_type")
            movement_permission = {
                StockMovement.MovementType.RECEIPT: "stock_entry",
                StockMovement.MovementType.RETURN: "stock_entry",
                StockMovement.MovementType.ADJUSTMENT: "stock_adjust",
                StockMovement.MovementType.INVENTORY: "inventory_validate",
                StockMovement.MovementType.DAMAGE: "stock_exit",
                StockMovement.MovementType.EXPIRY: "stock_exit",
                StockMovement.MovementType.TRANSFER_IN: "stock_entry",
                StockMovement.MovementType.TRANSFER_OUT: "stock_exit",
            }.get(movement_type)
            if movement_permission:
                required = any_permission(movement_permission, "stock_manage")
        if action == "create" and isinstance(view, CashMovementViewSet):
            movement_type = request.data.get("movement_type")
            movement_permission = (
                "cash_record_in" if movement_type == CashMovement.MovementType.IN else "cash_record_out"
            )
            required = any_permission(movement_permission, "cash_manage")
        if required is None:
            return False
        alternatives = required if required and isinstance(required[0], tuple) else (required,)
        return any(all(user.has_perm(f"stockmanager.{code}") for code in group) for group in alternatives)


class UserViewSet(ScopedModelViewSet):
    queryset = User.objects.all().order_by("full_name")
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("users_view", "users_manage"),
        "retrieve": any_permission("users_view", "users_manage"),
        "create": any_permission("users_create", "users_manage"),
        "update": any_permission("users_update", "users_manage"),
        "partial_update": any_permission("users_update", "users_manage"),
        "destroy": any_permission("users_deactivate", "users_manage"),
    }

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if user.role == User.Role.OWNER:
            store_id = self.request.query_params.get("store")
            if store_id:
                try:
                    store_id = int(store_id)
                except (TypeError, ValueError):
                    raise ValidationError({"store": "Identifiant de magasin invalide."})
                queryset = queryset.filter(store_assignments__store_id=store_id).distinct()
            return queryset
        assigned = user.store_assignments.values_list("store_id", flat=True)
        queryset = queryset.filter(store_assignments__store_id__in=assigned).distinct()
        store_id = self.request.query_params.get("store")
        if store_id:
            try:
                store_id = int(store_id)
            except (TypeError, ValueError):
                raise ValidationError({"store": "Identifiant de magasin invalide."})
            if not user.store_assignments.filter(store_id=store_id).exists():
                raise PermissionDenied("Vous n’avez pas accès à ce magasin.")
            queryset = queryset.filter(store_assignments__store_id=store_id)
        return queryset

    def perform_create(self, serializer):
        if serializer.validated_data.get("role") == User.Role.OWNER:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"role": "Le rôle propriétaire est réservé au compte principal."})
        serializer.save()

    def perform_update(self, serializer):
        if serializer.validated_data.get("role") == User.Role.OWNER and self.request.user.role != User.Role.OWNER:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Seul le propriétaire peut attribuer le rôle propriétaire.")
        if self.get_object().role == User.Role.OWNER and serializer.validated_data.get("role", User.Role.OWNER) != User.Role.OWNER:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"role": "Le rôle du propriétaire ne peut pas être modifié."})
        serializer.save()

    def perform_destroy(self, instance):
        if instance.role == User.Role.OWNER:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Le compte propriétaire ne peut pas être supprimé.")
        instance.status = User.Status.INACTIVE
        instance.save(update_fields=["status", "updated_at"])


class StoreViewSet(ScopedModelViewSet):
    queryset = Store.objects.all().order_by("name")
    serializer_class = StoreSerializer
    permission_classes = [IsAuthenticated]

    def create(self, request, *args, **kwargs):
        if request.user.role != User.Role.OWNER:
            raise PermissionDenied("Seul le propriétaire peut créer un magasin.")
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        if request.user.role != User.Role.OWNER:
            raise PermissionDenied("Seul le propriétaire peut modifier un magasin.")
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        if request.user.role != User.Role.OWNER:
            raise PermissionDenied("Seul le propriétaire peut modifier un magasin.")
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        if request.user.role != User.Role.OWNER:
            raise PermissionDenied("Seul le propriétaire peut supprimer un magasin.")
        store_id = self.get_object().pk
        with transaction.atomic():
            store = Store.objects.select_for_update().get(pk=store_id)
            has_stock_or_active_products = StoreProduct.objects.filter(store=store).filter(
                Q(on_hand_quantity__gt=0) | Q(is_active=True)
            ).exists()
            if has_stock_or_active_products:
                return Response(
                    {"detail": "Avant l’archivage, désactivez tous les produits du magasin et ramenez leur stock à zéro."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if store.status == "active" and not Store.objects.filter(status="active").exclude(pk=store.pk).exists():
                return Response(
                    {"detail": "L’entreprise doit conserver au moins un magasin actif."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            store.status = "inactive"
            store.save(update_fields=["status", "updated_at"])
        return Response(
            {"detail": "Magasin archivé. Son historique est conservé."},
            status=status.HTTP_200_OK,
        )

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role != User.Role.OWNER:
            queryset = queryset.filter(pk__in=self.request.user.store_assignments.values_list("store_id", flat=True))
        return queryset


class StoreProductViewSet(ScopedModelViewSet):
    queryset = StoreProduct.objects.select_related("store", "product").all()
    serializer_class = StoreProductSerializer
    http_method_names = ["get", "head", "options"]
    permission_classes = [IsAuthenticated, HasResourcePermission]
    http_method_names = ["get", "head", "options"]
    permission_map = {
        "list": any_permission("stock_view", "products_view", "sales_view", "sales_create", "products_manage"),
        "retrieve": any_permission("stock_view", "products_view", "sales_view", "sales_create", "products_manage"),
    }


@api_view(["GET", "PUT"])
@permission_classes([IsAuthenticated])
def product_availability(request):
    user = request.user
    if request.method == "GET":
        if user.role != User.Role.OWNER and not (
            user.has_perm("stockmanager.stock_view")
            or user.has_perm("stockmanager.products_view")
            or user.has_perm("stockmanager.products_manage")
            or user.has_perm("stockmanager.stock_manage")
            or user.has_perm("stockmanager.central_stock_view")
            or user.has_perm("stockmanager.central_stock_manage")
            or user.has_perm("stockmanager.central_transfer_create")
            or user.has_perm("stockmanager.central_transfer_history")
            or user.has_perm("stockmanager.central_transfer_receive")
        ):
            raise PermissionDenied("Permission requise : consultation des stocks ou gestion des produits.")
        stores = Store.objects.filter(status="active").order_by("name")
        if user.role != User.Role.OWNER:
            stores = stores.filter(pk__in=user.store_assignments.values_list("store_id", flat=True))
        can_access_central = user.role == User.Role.OWNER or any(user.has_perm(f"stockmanager.{code}") for code in (
            "central_stock_view", "central_stock_manage", "central_transfer_create", "central_transfer_history", "central_transfer_receive",
        ))
        store_rows = list(stores)
        store_ids = [store.pk for store in store_rows]
        stocks = {
            (row.product_id, row.store_id): row
            for row in StoreProduct.objects.filter(store_id__in=store_ids).select_related("product")
        }
        warehouse = get_central_warehouse()
        central_stocks = {
            row.product_id: row
            for row in CentralWarehouseStock.objects.filter(warehouse=warehouse)
        }
        products = Product.objects.filter(status="active").select_related("category").order_by("name")
        return Response({
            "locations": [
                *[{"id": store.pk, "type": "store", "name": store.name} for store in store_rows],
                *([{"id": warehouse.pk, "type": "central", "name": warehouse.name}] if can_access_central else []),
            ],
            "products": [
                {
                    "id": product.pk,
                    "code": product.code,
                    "name": product.name,
                    "category": product.category.name if product.category else "",
                    "unit": product.unit,
                    "locations": [
                        *[{
                            "id": store.pk,
                            "type": "store",
                            "assigned": bool((stock := stocks.get((product.pk, store.pk))) and stock.is_active),
                            "stock": str(stock.on_hand_quantity if stock else 0),
                        } for store in store_rows],
                        *([{
                            "id": warehouse.pk,
                            "type": "central",
                            "assigned": bool((central_stock := central_stocks.get(product.pk)) and central_stock.is_active),
                            "stock": str(central_stock.on_hand_quantity if central_stock else 0),
                        }] if can_access_central else []),
                    ],
                }
                for product in products
            ],
        })

    try:
        product_id = int(request.data.get("product"))
        location_id = int(request.data.get("location_id"))
        location_type = str(request.data.get("location_type"))
        assigned = request.data.get("assigned")
        if not isinstance(assigned, bool) or location_type not in ("store", "central"):
            raise ValueError
    except (TypeError, ValueError):
        raise ValidationError({"detail": "Produit, emplacement et état d’affectation invalides."})

    if user.role != User.Role.OWNER:
        permission = "central_stock_manage" if location_type == "central" else "products_update"
        if not (
            user.has_perm(f"stockmanager.{permission}")
            or user.has_perm("stockmanager.products_manage")
        ):
            raise PermissionDenied("Permission requise : modification de cet emplacement.")

    product = get_object_or_404(Product, pk=product_id, status="active")
    with transaction.atomic():
        if location_type == "store":
            store = get_object_or_404(Store.objects.select_for_update(), pk=location_id, status="active")
            if user.role != User.Role.OWNER and not user.store_assignments.filter(store=store).exists():
                raise PermissionDenied("Vous n’avez pas accès à ce magasin.")
            stock = StoreProduct.objects.select_for_update().filter(store=store, product=product).first()
            if stock and not assigned and stock.on_hand_quantity > 0:
                raise ValidationError({"assigned": "Le produit doit être à zéro avant de retirer son affectation."})
            if stock is None and assigned:
                stock = StoreProduct.objects.create(store=store, product=product, on_hand_quantity=0)
            if stock:
                stock.is_active = assigned
                stock.save(update_fields=["is_active", "updated_at"])
        else:
            warehouse = get_central_warehouse(lock=True)
            stock = CentralWarehouseStock.objects.select_for_update().filter(warehouse=warehouse, product=product).first()
            if stock and not assigned and stock.on_hand_quantity > 0:
                raise ValidationError({"assigned": "Le produit doit être à zéro avant de retirer son affectation."})
            if stock is None and assigned:
                stock = CentralWarehouseStock.objects.create(warehouse=warehouse, product=product, on_hand_quantity=0)
            if stock:
                stock.is_active = assigned
                stock.save(update_fields=["is_active", "updated_at"])
    return Response({"product": product.pk, "location_type": location_type, "location_id": location_id, "assigned": assigned})


class ProductViewSet(ScopedModelViewSet):
    queryset = Product.objects.select_related("category").all().order_by("name")
    serializer_class = ProductSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("products_view", "sales_view", "sales_create", "products_manage"),
        "retrieve": any_permission("products_view", "sales_view", "sales_create", "products_manage"),
        "create": any_permission("products_create", "products_manage"),
        "update": any_permission("products_update", "products_price_sale", "products_manage"),
        "partial_update": any_permission("products_update", "products_price_sale", "products_manage"),
        "destroy": any_permission("products_delete", "products_manage"),
    }

    def create(self, request, *args, **kwargs):
        # QueryDict.copy() deep-copies values and raises TypeError for uploaded
        # files backed by a BufferedRandom. Build a shallow dict for multipart data.
        data = {key: request.data.get(key) for key in request.data}
        auto_generate_code = data.get("auto_generate_code", False)
        if str(auto_generate_code).lower() in ("true", "1", "yes", "on"):
            data["code"] = ""
        category = request.data.get("category") or request.data.get("category_label", "")
        data["category_label"] = category if isinstance(category, str) else ""
        if "price" in data and "retail_price" not in data:
            data["retail_price"] = data.pop("price")
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        product = serializer.save()
        return Response(self.get_serializer(product).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        # Preserve uploaded image objects without deep-copying their file handles.
        data = {key: request.data.get(key) for key in request.data}
        if "category" in data and isinstance(data["category"], str):
            data["category_label"] = data.pop("category")
        if "price" in data and "retail_price" not in data:
            data["retail_price"] = data.pop("price")
        serializer = self.get_serializer(instance, data=data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(serializer.data)


class ProductCategoryViewSet(ScopedModelViewSet):
    queryset = ProductCategory.objects.all().order_by("name")
    serializer_class = ProductCategorySerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("products_view", "products_create", "sales_view", "sales_create", "categories_manage", "products_manage"),
        "retrieve": any_permission("products_view", "products_create", "sales_view", "sales_create", "categories_manage", "products_manage"),
        "create": any_permission("categories_manage", "products_manage"),
        "update": any_permission("categories_manage", "products_manage"),
        "partial_update": any_permission("categories_manage", "products_manage"),
        "destroy": any_permission("categories_manage", "products_manage"),
    }

    def destroy(self, request, *args, **kwargs):
        category = self.get_object()
        with transaction.atomic():
            category = ProductCategory.objects.select_for_update().get(pk=category.pk)
            if category.products.exists():
                return Response(
                    {"detail": "Cette catégorie est utilisée par des produits. Modifiez son nom ou réaffectez les produits avant de la supprimer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            category.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CustomerViewSet(ScopedModelViewSet):
    queryset = Customer.objects.all().order_by("name")
    serializer_class = CustomerSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("customers_view", "customers_manage", "sales_create", "reports_view"),
        "retrieve": any_permission("customers_view", "customers_manage", "sales_create", "reports_view"),
        "create": any_permission("customers_create", "customers_manage"),
        "update": any_permission("customers_update", "customers_manage"),
        "partial_update": any_permission("customers_update", "customers_manage"),
        "destroy": any_permission("customers_delete", "customers_manage"),
    }

    def get_queryset(self):
        queryset = super().get_queryset()
        search = self.request.query_params.get("search", "").strip()[:160]
        if search:
            queryset = queryset.filter(name__icontains=search, status="active")
        return queryset


class SupplierViewSet(ScopedModelViewSet):
    queryset = Supplier.objects.all().order_by("name")
    serializer_class = SupplierSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("suppliers_view", "purchases_view", "purchases_manage", "central_purchase_receive"),
        "retrieve": any_permission("suppliers_view", "purchases_view", "purchases_manage", "central_purchase_receive"),
        "create": any_permission("suppliers_create", "purchases_manage"),
        "update": any_permission("suppliers_update", "purchases_manage"),
        "partial_update": any_permission("suppliers_update", "purchases_manage"),
        "destroy": any_permission("suppliers_delete", "purchases_manage"),
    }


class CashSessionViewSet(ScopedModelViewSet):
    queryset = CashSession.objects.select_related("store", "opened_by", "closed_by").all().order_by("-opened_at")
    serializer_class = CashSessionSerializer
    http_method_names = ["get", "head", "options"]
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("cash_other_view", "cash_own_view", "cash_manage", "cash_open", "sales_create"),
        "retrieve": any_permission("cash_other_view", "cash_own_view", "cash_manage", "cash_open", "sales_create"),
    }

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if (
            user.role != User.Role.OWNER
            and not user.has_perm("stockmanager.cash_other_view")
            and not user.has_perm("stockmanager.cash_manage")
        ):
            if user.has_perm("stockmanager.cash_open"):
                queryset = queryset.filter(Q(opened_by=user) | Q(status=CashSession.Status.OPEN))
            else:
                queryset = queryset.filter(opened_by=user)
        return queryset


class SaleViewSet(ScopedModelViewSet):
    queryset = Sale.objects.select_related("store", "customer", "cashier", "cash_session").prefetch_related("items", "payments").all().order_by("-sold_at", "-pk")
    serializer_class = SaleSerializer
    http_method_names = ["get", "post", "patch", "head", "options"]
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("sales_view", "sales_history", "reports_sales_view", "reports_view"),
        "retrieve": any_permission("sales_view", "sales_detail", "sales_history", "reports_view"),
        "create": any_permission("sales_create"),
        "checkout": any_permission("sales_create"),
        "history": any_permission("sales_history", "sales_recent_view"),
        "cancel": any_permission("sales_cancel"),
        "stats": any_permission("sales_stats", "reports_sales_view", "reports_view"),
        "partial_update": any_permission("receivables_manage", "customers_manage"),
    }

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if (
            user.role != User.Role.OWNER
            and not user.has_perm("stockmanager.sales_other_cashiers")
            and not user.has_perm("stockmanager.reports_view")
        ):
            queryset = queryset.filter(cashier=user)
        params = self.request.query_params
        if params.get("status"):
            if params["status"] not in Sale.Status.values:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({"status": "Statut de vente invalide."})
            queryset = queryset.filter(status=params["status"])
        if params.get("user") or params.get("cashier"):
            queryset = queryset.filter(cashier_id=params.get("user") or params.get("cashier"))
        return queryset

    @action(detail=False, methods=["get"])
    def history(self, request):
        queryset = self.filter_queryset(self.get_queryset())
        return Response(self.get_serializer(queryset, many=True).data)

    @action(detail=False, methods=["get"])
    def stats(self, request):
        queryset = self.filter_queryset(self.get_queryset()).filter(status=Sale.Status.COMPLETED)
        totals = queryset.aggregate(revenue=Sum("total_amount"))
        sale_ids = list(queryset.values_list("id", flat=True))
        cost = sum((line.unit_cost_snapshot * line.quantity for line in SaleItem.objects.filter(sale_id__in=sale_ids)), Decimal("0"))
        items = SaleItem.objects.filter(sale_id__in=sale_ids).values("product_name_snapshot").annotate(quantity=Sum("quantity")).order_by("-quantity")[:10]
        data = {
            "count": queryset.count(),
            "revenue": totals["revenue"] or Decimal("0"),
            "top_products": list(items),
        }
        if request.user.role == User.Role.OWNER or request.user.has_perm("stockmanager.view_purchase_costs"):
            data["profit"] = (totals["revenue"] or Decimal("0")) - cost
        return Response(data)

    def create(self, request, *args, **kwargs):
        return Response(
            {"detail": "Utilisez le point de vente pour enregistrer une vente."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def update(self, request, *args, **kwargs):
        allowed_fields = {"credit_status", "writeoff_reason"}
        if set(request.data) - allowed_fields:
            return Response(
                {"detail": "Seul le statut de la créance peut être modifié."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            instance = Sale.objects.select_for_update().filter(pk=kwargs["pk"]).first()
            if instance is None:
                return Response({"detail": "Vente introuvable."}, status=status.HTTP_404_NOT_FOUND)
            credit_status = request.data.get("credit_status", instance.credit_status)
            if credit_status not in Sale.CreditStatus.values:
                return Response({"credit_status": "Statut de créance invalide."}, status=status.HTTP_400_BAD_REQUEST)
            if instance.credit_status not in (Sale.CreditStatus.OPEN, Sale.CreditStatus.DISPUTED):
                return Response({"detail": "Cette créance ne peut plus être modifiée."}, status=status.HTTP_409_CONFLICT)
            if credit_status == Sale.CreditStatus.WRITTEN_OFF and request.user.role != User.Role.OWNER:
                return Response({"detail": "Seul le propriétaire peut radier une créance."}, status=status.HTTP_403_FORBIDDEN)
            if credit_status == Sale.CreditStatus.NONE:
                paid_total = instance.payments.filter(status=Payment.Status.CONFIRMED).aggregate(
                    total=Sum("amount"),
                )["total"] or Decimal("0")
                if paid_total < instance.total_amount:
                    return Response(
                        {"credit_status": "La créance ne peut être clôturée qu’après son règlement intégral."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            writeoff_reason = request.data.get("writeoff_reason", instance.writeoff_reason)
            if credit_status == Sale.CreditStatus.WRITTEN_OFF and not str(writeoff_reason or "").strip():
                return Response(
                    {"writeoff_reason": "Un motif est obligatoire pour radier une créance."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            serializer = self.get_serializer(instance, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            self.perform_update(serializer)
            ActivityLog.objects.create(
                store=instance.store,
                actor_user=request.user,
                action=f"receivable_{credit_status}",
                entity_type="sale",
                entity_id=str(instance.pk),
                summary=f"Créance de la vente {instance.sale_number} mise à jour.",
                details={"writeoff_reason": writeoff_reason} if credit_status == Sale.CreditStatus.WRITTEN_OFF else None,
            )
        return Response(serializer.data)

    @action(detail=False, methods=["post"], url_path="checkout")
    def checkout(self, request):
        data = request.data
        items = data.get("items")
        if not isinstance(items, list) or not items:
            return Response({"items": "Ajoutez au moins un produit."}, status=status.HTTP_400_BAD_REQUEST)
        sale_type = data.get("sale_type", Sale.SaleType.RETAIL)
        method = data.get("method", Payment.Method.CASH)
        if sale_type not in Sale.SaleType.values:
            return Response({"sale_type": "Type de vente invalide."}, status=status.HTTP_400_BAD_REQUEST)
        if method not in (*Payment.Method.values, "credit"):
            return Response({"method": "Mode de paiement invalide."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            requested_quantities = {}
            for item in items:
                if not isinstance(item, dict):
                    return Response({"items": "Chaque ligne doit contenir un produit et une quantité."}, status=status.HTTP_400_BAD_REQUEST)
                product_id = int(item.get("product"))
                quantity = Decimal(str(item.get("quantity", "0")))
                if product_id <= 0 or quantity <= 0:
                    return Response({"items": "Quantités ou produits incorrects."}, status=status.HTTP_400_BAD_REQUEST)
                requested_quantities[product_id] = requested_quantities.get(product_id, Decimal("0")) + quantity

            with transaction.atomic():
                store = Store.objects.select_for_update().get(pk=data["store"], status="active")
                if request.user.role != User.Role.OWNER and not request.user.store_assignments.filter(store=store).exists():
                    return Response({"detail": "Vous n’avez pas accès à ce magasin."}, status=status.HTTP_403_FORBIDDEN)
                cash_session = None
                if sale_type == Sale.SaleType.RETAIL or method == Payment.Method.CASH:
                    cash_session = get_object_or_404(
                        CashSession.objects.select_for_update(),
                        store=store,
                        status=CashSession.Status.OPEN,
                    )
                    if timezone.localdate(cash_session.opened_at) != timezone.localdate():
                        return Response(
                            {"detail": "Clôturez la session de la veille avant d’enregistrer une vente."},
                            status=status.HTTP_409_CONFLICT,
                        )

                subtotal = Decimal("0")
                prepared_items = []
                for product_id, quantity in requested_quantities.items():
                    product = get_object_or_404(Product, pk=product_id, status="active")
                    store_product = get_object_or_404(
                        StoreProduct.objects.select_for_update(),
                        store=store,
                        product=product,
                        is_active=True,
                    )
                    if store_product.on_hand_quantity < quantity:
                        return Response({"items": f"Stock insuffisant pour {product.name}."}, status=status.HTTP_400_BAD_REQUEST)
                    unit_price = product.wholesale_price if sale_type == Sale.SaleType.WHOLESALE and product.wholesale_price is not None else product.retail_price
                    line_total = (unit_price * quantity).quantize(Decimal("0.01"))
                    subtotal += line_total
                    prepared_items.append((product, store_product, quantity, unit_price, line_total))

                discount = Decimal(str(data.get("discount_amount", "0"))).quantize(Decimal("0.01"))
                if discount < 0 or discount > subtotal:
                    return Response({"discount_amount": "Remise invalide."}, status=status.HTTP_400_BAD_REQUEST)
                approval_overrides = {}
                discount_percent = discount * Decimal("100") / subtotal if subtotal else Decimal("0")
                settings = BusinessSettings.objects.filter(pk=1).first()
                approval_limit = min(
                    request.user.discount_limit_percent,
                    settings.discount_approval_limit if settings else Decimal("5"),
                )
                if discount_percent > approval_limit:
                    if not request.user.has_perm("stockmanager.discount_approve"):
                        return Response(
                            {"discount_amount": "Cette remise dépasse votre plafond d’autorisation."},
                            status=status.HTTP_403_FORBIDDEN,
                        )
                    approval_overrides["discount_percent"] = str(discount_percent)
                effective_price_factor = (subtotal - discount) / subtotal if subtotal else Decimal("1")
                if any(unit_price * effective_price_factor < store_product.average_cost for _, store_product, _, unit_price, _ in prepared_items):
                    if not request.user.has_perm("stockmanager.below_cost_approve"):
                        return Response(
                            {"discount_amount": "La vente sous le prix d’achat nécessite une autorisation."},
                            status=status.HTTP_403_FORBIDDEN,
                        )
                    approval_overrides["below_cost"] = True
                total = (subtotal - discount).quantize(Decimal("0.01"))
                customer = None
                if data.get("customer"):
                    customer = Customer.objects.select_for_update().filter(
                        pk=data["customer"],
                        status="active",
                    ).first()
                    if customer is None:
                        return Response({"customer": "Client actif introuvable."}, status=status.HTTP_400_BAD_REQUEST)
                else:
                    customer_name = data.get("customer_name", "")
                    if not isinstance(customer_name, str):
                        return Response({"customer_name": "Le nom du client doit être du texte."}, status=status.HTTP_400_BAD_REQUEST)
                    customer_name = customer_name.strip()
                    if customer_name and customer_name.casefold() not in ("comptoir", "client comptoir"):
                        if len(customer_name) > 160:
                            return Response({"customer_name": "Le nom du client ne peut pas dépasser 160 caractères."}, status=status.HTTP_400_BAD_REQUEST)
                        customer = Customer.objects.select_for_update().filter(
                            name__iexact=customer_name,
                            status="active",
                        ).order_by("pk").first()
                        if customer is None and Customer.objects.filter(
                            name__iexact=customer_name,
                        ).exists():
                            return Response({"customer": "Ce client est inactif."}, status=status.HTTP_400_BAD_REQUEST)
                        if customer is None:
                            customer = Customer.objects.create(
                                name=customer_name,
                                customer_type="wholesale" if sale_type == Sale.SaleType.WHOLESALE else "retail",
                            )
                amount_received = Decimal(str(data.get("amount_received", total)))
                if method != "credit" and amount_received < total:
                    return Response({"amount_received": "Le règlement est inférieur au total."}, status=status.HTTP_400_BAD_REQUEST)
                if method == "credit" and customer is None:
                    return Response({"customer": "Un client est obligatoire pour une vente à crédit."}, status=status.HTTP_400_BAD_REQUEST)
                if method == "credit":
                    credit_sales = Sale.objects.filter(
                        customer=customer,
                        status=Sale.Status.COMPLETED,
                        credit_status__in=(Sale.CreditStatus.OPEN, Sale.CreditStatus.DISPUTED),
                    )
                    credit_total = credit_sales.aggregate(total=Sum("total_amount"))["total"] or Decimal("0")
                    credit_paid = Payment.objects.filter(
                        sale__in=credit_sales,
                        status=Payment.Status.CONFIRMED,
                    ).aggregate(total=Sum("amount"))["total"] or Decimal("0")
                    credit_balance = max(Decimal("0"), credit_total - credit_paid)
                    if total > customer.credit_limit - credit_balance:
                        if not request.user.has_perm("stockmanager.credit_approve"):
                            return Response(
                                {"customer": "Le plafond de crédit du client serait dépassé."},
                                status=status.HTTP_400_BAD_REQUEST,
                            )
                        approval_overrides["credit_limit"] = str(customer.credit_limit)

                sale_number = f"{store.invoice_prefix}-{store.next_sale_no:06d}"
                store.next_sale_no += 1
                store.save(update_fields=["next_sale_no"])
                sale = Sale.objects.create(
                    store=store,
                    sale_number=sale_number,
                    customer=customer,
                    cashier=request.user,
                    cash_session=cash_session,
                    sale_type=sale_type,
                    status=Sale.Status.COMPLETED,
                    sold_at=timezone.now(),
                    subtotal=subtotal,
                    discount_amount=discount,
                    total_amount=total,
                    amount_received=amount_received if method != "credit" else Decimal("0"),
                    change_amount=max(Decimal("0"), amount_received - total) if method != "credit" else Decimal("0"),
                    due_at=data.get("due_at"),
                    credit_status=Sale.CreditStatus.OPEN if method == "credit" else Sale.CreditStatus.NONE,
                    notes=data.get("notes", ""),
                )
                for product, store_product, quantity, unit_price, line_total in prepared_items:
                    line = SaleItem.objects.create(
                        sale=sale,
                        product=product,
                        product_code_snapshot=product.code,
                        product_name_snapshot=product.name,
                        unit_snapshot=product.unit,
                        quantity=quantity,
                        unit_price=unit_price,
                        unit_cost_snapshot=store_product.average_cost,
                        line_total=line_total,
                    )
                    store_product.on_hand_quantity -= quantity
                    store_product.save(update_fields=["on_hand_quantity", "updated_at"])
                    StockMovement.objects.create(
                        store=store,
                        product=product,
                        movement_type=StockMovement.MovementType.SALE,
                        quantity_delta=-quantity,
                        unit_cost=store_product.average_cost,
                        reason=f"Vente {sale_number}",
                        occurred_at=sale.sold_at,
                        created_by=request.user,
                        sale_item=line,
                    )
                if method != "credit" and total > 0:
                    Payment.objects.create(
                        store=store,
                        direction=Payment.Direction.IN,
                        method=method,
                        amount=total,
                        status=Payment.Status.CONFIRMED,
                        paid_at=sale.sold_at,
                        customer=customer,
                        sale=sale,
                        cash_session=cash_session,
                        recorded_by=request.user,
                        verified_by=request.user,
                        verified_at=sale.sold_at,
                    )
                if approval_overrides:
                    ActivityLog.objects.create(
                        store=store,
                        actor_user=request.user,
                        action="sale_approval_override",
                        entity_type="sale",
                        entity_id=str(sale.pk),
                        summary=f"Autorisation exceptionnelle pour la vente {sale.sale_number}.",
                        details=approval_overrides,
                    )
        except (KeyError, TypeError, ValueError, InvalidOperation, Store.DoesNotExist):
            return Response({"detail": "Les données de la vente sont invalides."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(SaleSerializer(sale).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        reason = str(request.data.get("reason", "")).strip()
        if not reason:
            return Response({"reason": "Le motif d’annulation est obligatoire."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            sale = Sale.objects.select_for_update().filter(pk=pk).first()
            if sale is None:
                return Response({"detail": "Vente introuvable."}, status=status.HTTP_404_NOT_FOUND)
            if request.user.role != User.Role.OWNER and not request.user.store_assignments.filter(store=sale.store).exists():
                return Response({"detail": "Vous n’avez pas accès à ce magasin."}, status=status.HTTP_403_FORBIDDEN)
            if sale.status != Sale.Status.COMPLETED:
                return Response({"detail": "Seule une vente validée peut être annulée."}, status=status.HTTP_409_CONFLICT)

            now = timezone.now()
            for line in sale.items.select_related("product").all():
                stock = StoreProduct.objects.select_for_update().get(store=sale.store, product=line.product)
                stock.on_hand_quantity += line.quantity
                stock.save(update_fields=["on_hand_quantity", "updated_at"])
                StockMovement.objects.create(
                    store=sale.store,
                    product=line.product,
                    movement_type=StockMovement.MovementType.RETURN,
                    quantity_delta=line.quantity,
                    unit_cost=line.unit_cost_snapshot,
                    reason=f"Annulation {sale.sale_number}: {reason}",
                    occurred_at=now,
                    created_by=request.user,
                    sale_item=line,
                )

            for payment in sale.payments.filter(
                direction=Payment.Direction.IN,
                status=Payment.Status.CONFIRMED,
            ):
                Payment.objects.create(
                    store=payment.store,
                    direction=Payment.Direction.OUT,
                    method=payment.method,
                    amount=payment.amount,
                    reference=f"Annulation {sale.sale_number}",
                    status=Payment.Status.CONFIRMED,
                    paid_at=now,
                    customer=payment.customer,
                    sale=sale,
                    cash_session=payment.cash_session,
                    recorded_by=request.user,
                    verified_by=request.user,
                    verified_at=now,
                    verification_note=reason,
                )

            sale.status = Sale.Status.CANCELLED
            sale.credit_status = Sale.CreditStatus.NONE
            sale.cancelled_at = now
            sale.cancelled_by = request.user
            sale.cancellation_reason = reason
            sale.save(update_fields=["status", "credit_status", "cancelled_at", "cancelled_by", "cancellation_reason", "updated_at"])
            ActivityLog.objects.create(
                store=sale.store,
                actor_user=request.user,
                action="sale_cancelled",
                entity_type="sale",
                entity_id=str(sale.pk),
                summary=f"Vente {sale.sale_number} annulée.",
                details={"reason": reason},
            )
        return Response(self.get_serializer(sale).data)


class SaleItemViewSet(ScopedModelViewSet):
    queryset = SaleItem.objects.select_related("sale", "product").all()
    serializer_class = SaleItemSerializer
    http_method_names = ["get", "head", "options"]
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("sales_detail", "sales_history"),
        "retrieve": any_permission("sales_detail", "sales_history"),
    }

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if (
            user.role != User.Role.OWNER
            and not user.has_perm("stockmanager.sales_other_cashiers")
            and not user.has_perm("stockmanager.reports_view")
        ):
            queryset = queryset.filter(sale__cashier=user)
        return queryset


class PurchaseViewSet(ScopedModelViewSet):
    queryset = Purchase.objects.select_related("store", "supplier", "created_by").all().order_by("-ordered_at")
    serializer_class = PurchaseSerializer
    http_method_names = ["get", "post", "head", "options"]
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("purchases_view", "purchases_history", "purchases_manage"),
        "retrieve": any_permission("purchases_view", "purchases_history", "purchases_manage"),
        "create": any_permission("purchases_create", "purchases_manage"),
        "receive": any_permission("purchases_create", "purchases_validate", "purchases_manage"),
    }

    def create(self, request, *args, **kwargs):
        return Response(
            {"detail": "Utilisez le point de réception pour enregistrer un achat."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=False, methods=["post"], url_path="receive")
    def receive(self, request):
        data = request.data
        try:
            quantity = Decimal(str(data["quantity"]))
            unit_cost = Decimal(str(data["unit_cost"]))
            shipping_cost = Decimal(str(data.get("shipping_cost", "0")))
            paid_amount = Decimal(str(data.get("paid_amount", "0")))
            method = data.get("method", Payment.Method.CASH)
            if method not in Payment.Method.values:
                return Response({"method": "Mode de paiement invalide."}, status=status.HTTP_400_BAD_REQUEST)
            if quantity <= 0 or unit_cost <= 0 or shipping_cost < 0 or paid_amount < 0:
                raise InvalidOperation
            with transaction.atomic():
                store = Store.objects.select_for_update().get(pk=data["store"], status="active")
                if not user_can_access_store(request.user, store):
                    return Response({"detail": "Vous n’avez pas accès à ce magasin."}, status=status.HTTP_403_FORBIDDEN)
                cash_session = None
                if paid_amount and method == Payment.Method.CASH:
                    cash_session = CashSession.objects.select_for_update().filter(
                        store=store,
                        status=CashSession.Status.OPEN,
                    ).first()
                supplier = get_object_or_404(Supplier, pk=data["supplier"], status="active")
                product = get_object_or_404(Product, pk=data["product"], status="active")
                subtotal = quantity * unit_cost
                total = subtotal + shipping_cost
                if paid_amount > total:
                    return Response({"paid_amount": "Le règlement dépasse le total."}, status=status.HTTP_400_BAD_REQUEST)
                store_product, _ = StoreProduct.objects.select_for_update().get_or_create(
                    store=store,
                    product=product,
                    defaults={"on_hand_quantity": 0},
                )
                purchase_number = f"{store.invoice_prefix}-A{store.next_purchase_no:05d}"
                store.next_purchase_no += 1
                store.save(update_fields=["next_purchase_no"])
                purchase = Purchase.objects.create(
                    store=store,
                    supplier=supplier,
                    purchase_number=purchase_number,
                    supplier_invoice_number=data.get("supplier_invoice_number", ""),
                    status=Purchase.Status.RECEIVED,
                    ordered_at=timezone.now(),
                    received_at=timezone.now(),
                    subtotal=subtotal,
                    shipping_cost=shipping_cost,
                    total_amount=total,
                    due_at=data.get("due_at"),
                    notes=data.get("notes", ""),
                    created_by=request.user,
                )
                item = PurchaseItem.objects.create(
                    purchase=purchase,
                    product=product,
                    product_code_snapshot=product.code,
                    product_name_snapshot=product.name,
                    unit_snapshot=product.unit,
                    quantity=quantity,
                    unit_cost=unit_cost,
                    line_total=subtotal,
                )
                previous_quantity = store_product.on_hand_quantity
                store_product.average_cost = (
                    (previous_quantity * store_product.average_cost + quantity * unit_cost) / (previous_quantity + quantity)
                    if previous_quantity + quantity else unit_cost
                )
                store_product.on_hand_quantity += quantity
                store_product.save(update_fields=["on_hand_quantity", "average_cost", "updated_at"])
                StockMovement.objects.create(
                    store=store,
                    product=product,
                    movement_type=StockMovement.MovementType.RECEIPT,
                    quantity_delta=quantity,
                    unit_cost=unit_cost,
                    reason=f"Réception {purchase_number}",
                    occurred_at=purchase.received_at,
                    created_by=request.user,
                    purchase_item=item,
                )
                if paid_amount:
                    Payment.objects.create(
                        store=store,
                        direction=Payment.Direction.OUT,
                        method=method,
                        amount=paid_amount,
                        reference=data.get("reference") or None,
                        status=Payment.Status.CONFIRMED,
                        paid_at=timezone.now(),
                        supplier=supplier,
                        purchase=purchase,
                        cash_session=cash_session,
                        recorded_by=request.user,
                        verified_by=request.user,
                        verified_at=timezone.now(),
                    )
        except (KeyError, ValueError, InvalidOperation, Store.DoesNotExist):
            return Response({"detail": "Les données de réception sont invalides."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(PurchaseSerializer(purchase).data, status=status.HTTP_201_CREATED)


class PurchaseItemViewSet(ScopedModelViewSet):
    queryset = PurchaseItem.objects.select_related("purchase", "product").all()
    serializer_class = PurchaseItemSerializer
    http_method_names = ["get", "head", "options"]
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("purchases_view", "purchases_history", "purchases_manage"),
        "retrieve": any_permission("purchases_view", "purchases_history", "purchases_manage"),
    }


class StockMovementViewSet(ScopedModelViewSet):
    queryset = StockMovement.objects.select_related("store", "product", "created_by").all().order_by("-occurred_at")
    serializer_class = StockMovementSerializer
    http_method_names = ["get", "head", "options"]
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("stock_movements_view", "stock_view", "reports_stock_view", "reports_view", "stock_manage"),
        "retrieve": any_permission("stock_movements_view", "stock_view", "reports_stock_view", "reports_view", "stock_manage"),
    }


def get_central_warehouse(*, lock=False):
    manager = CentralWarehouse.objects.select_for_update() if lock else CentralWarehouse.objects
    warehouse, _ = manager.get_or_create(pk=1, defaults={"name": "Dépôt central"})
    return warehouse


class CentralWarehouseViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("central_warehouse_view", "central_stock_view", "central_stock_manage", "central_movements_view", "central_transfer_create", "central_transfer_history", "central_transfer_receive", "central_purchase_receive"),
        "stock": (("central_stock_view",), ("central_transfer_create",), ("central_transfer_history",), ("central_purchase_receive",)),
        "movements": (("central_movements_view",), ("central_transfer_create",)),
        "catalog": (("central_stock_view",), ("central_transfer_create",), ("central_purchase_receive",)),
        "receipts": ("central_purchase_receive",),
        "create": ("central_transfer_create",),
        "adjust": ("central_stock_manage",),
    }

    def list(self, request):
        warehouse = get_central_warehouse()
        stocks = CentralWarehouseStock.objects.filter(warehouse=warehouse, is_active=True).select_related("product")
        totals = stocks.aggregate(
            quantity=Sum("on_hand_quantity"),
            value=Sum(ExpressionWrapper(F("on_hand_quantity") * F("average_cost"), output_field=DecimalField(max_digits=38, decimal_places=2))),
        )
        transit = CentralStockTransferItem.objects.filter(
            transfer__warehouse=warehouse,
            transfer__status=CentralStockTransfer.Status.IN_TRANSIT,
        ).aggregate(quantity=Sum("quantity_sent"))["quantity"] or Decimal("0")
        data = {
            "id": warehouse.pk,
            "name": warehouse.name,
            "product_count": stocks.filter(on_hand_quantity__gt=0).count(),
            "quantity": totals["quantity"] or Decimal("0"),
            "in_transit_quantity": transit,
        }
        if request.user.role == User.Role.OWNER or request.user.has_perm("stockmanager.view_purchase_costs"):
            data["stock_value"] = totals["value"] or Decimal("0")
        return Response(data)

    @action(detail=False, methods=["get"])
    def stock(self, request):
        warehouse = get_central_warehouse()
        queryset = CentralWarehouseStock.objects.filter(warehouse=warehouse, is_active=True).select_related("product").order_by("product__name")
        product_id = request.query_params.get("product")
        search = request.query_params.get("search")
        if product_id:
            try:
                queryset = queryset.filter(product_id=int(product_id))
            except (TypeError, ValueError):
                raise ValidationError({"product": "Identifiant de produit invalide."})
        if search:
            queryset = queryset.filter(Q(product__name__icontains=search) | Q(product__code__icontains=search))
        return Response(CentralWarehouseStockSerializer(queryset, many=True, context={"request": request}).data)

    @action(detail=False, methods=["get"])
    def catalog(self, request):
        products = Product.objects.filter(status="active").order_by("name")
        return Response(ProductSerializer(products, many=True).data)

    @action(detail=False, methods=["get"])
    def movements(self, request):
        queryset = CentralWarehouseMovement.objects.filter(warehouse_id=1).select_related(
            "product", "created_by", "receipt_item__receipt", "transfer_item__transfer",
        ).order_by("-occurred_at", "-pk")
        product_id = request.query_params.get("product")
        start = request.query_params.get("from")
        end = request.query_params.get("to")
        if product_id:
            try:
                queryset = queryset.filter(product_id=int(product_id))
            except (TypeError, ValueError):
                raise ValidationError({"product": "Identifiant de produit invalide."})
        if start:
            queryset = queryset.filter(occurred_at__gte=parse_store_date(start, "from"))
        if end:
            queryset = queryset.filter(occurred_at__lte=parse_store_date(end, "to", end_of_day=True))
        return Response(CentralWarehouseMovementSerializer(queryset, many=True).data)

    @action(detail=False, methods=["post"], url_path="adjust")
    def adjust(self, request):
        try:
            product_id = int(request.data["product"])
            delta = Decimal(str(request.data["quantity_delta"]))
            reason = str(request.data.get("reason", "")).strip()
        except (KeyError, TypeError, ValueError, InvalidOperation):
            raise ValidationError({"detail": "Produit, quantité et motif sont requis."})
        if (
            product_id <= 0 or not delta.is_finite() or delta == 0
            or delta != delta.quantize(Decimal("0.001"))
            or abs(delta) >= Decimal("1000000000000000") or not reason or len(reason) > 500
        ):
            raise ValidationError({"detail": "Quantité ou motif invalide."})
        product = get_object_or_404(Product, pk=product_id, status="active")
        with transaction.atomic():
            warehouse = get_central_warehouse(lock=True)
            stock = CentralWarehouseStock.objects.select_for_update().filter(
                warehouse=warehouse, product=product,
            ).first()
            if stock is None:
                if delta < 0:
                    raise ValidationError({"quantity_delta": "Stock central insuffisant."})
                stock = CentralWarehouseStock.objects.create(warehouse=warehouse, product=product)
            if not stock.is_active:
                raise ValidationError({"product": "Affectez d’abord ce produit au dépôt central."})
            if stock.on_hand_quantity + delta < 0:
                raise ValidationError({"quantity_delta": "Stock central insuffisant."})
            stock.on_hand_quantity += delta
            stock.save(update_fields=["on_hand_quantity", "updated_at"])
            movement = CentralWarehouseMovement.objects.create(
                warehouse=warehouse,
                product=product,
                movement_type=CentralWarehouseMovement.MovementType.ADJUSTMENT,
                quantity_delta=delta,
                unit_cost=stock.average_cost,
                reason=reason,
                occurred_at=timezone.now(),
                created_by=request.user,
            )
        return Response(CentralWarehouseMovementSerializer(movement, context={"request": request}).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["post"], url_path="receipts")
    def receipts(self, request):
        data = request.data
        try:
            supplier_id = int(data["supplier"])
            shipping_cost = Decimal(str(data.get("shipping_cost", "0")))
            items_data = data["items"]
            if not isinstance(items_data, list) or not items_data:
                raise ValueError
            items = {}
            for row in items_data:
                product_id = int(row["product"])
                quantity = Decimal(str(row["quantity"]))
                unit_cost = Decimal(str(row["unit_cost"]))
                if (
                    product_id <= 0 or not quantity.is_finite() or not unit_cost.is_finite()
                    or quantity <= 0 or unit_cost < 0 or quantity != quantity.quantize(Decimal("0.001"))
                    or product_id in items
                ):
                    raise ValueError
                items[product_id] = (quantity, unit_cost)
            if not shipping_cost.is_finite() or shipping_cost < 0:
                raise ValueError
        except (KeyError, TypeError, ValueError, InvalidOperation):
            return Response({"detail": "Fournisseur, frais et lignes de réception invalides."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            warehouse = get_central_warehouse(lock=True)
            supplier = Supplier.objects.filter(pk=supplier_id, status="active").first()
            products = {item.pk: item for item in Product.objects.filter(pk__in=sorted(items), status="active")}
            if not supplier or len(products) != len(items):
                return Response({"detail": "Fournisseur ou produit introuvable/inactif."}, status=status.HTTP_400_BAD_REQUEST)
            subtotal = sum((quantity * unit_cost for quantity, unit_cost in items.values()), Decimal("0")).quantize(Decimal("0.01"))
            received_at = timezone.now()
            receipt = CentralWarehouseReceipt.objects.create(
                warehouse=warehouse,
                supplier=supplier,
                supplier_invoice_number=str(data.get("supplier_invoice_number", ""))[:80] or None,
                received_at=received_at,
                subtotal=subtotal,
                shipping_cost=shipping_cost,
                total_amount=subtotal + shipping_cost,
                notes=str(data.get("notes", ""))[:2000],
                created_by=request.user,
            )
            receipt.receipt_number = f"DC-R-{receipt.pk:08d}"
            receipt.save(update_fields=["receipt_number"])
            stock_rows = {
                row.product_id: row
                for row in CentralWarehouseStock.objects.select_for_update().filter(
                    warehouse=warehouse, product_id__in=sorted(items),
                ).order_by("product_id")
            }
            for product_id in sorted(items):
                product = products[product_id]
                quantity, unit_cost = items[product_id]
                stock = stock_rows.get(product_id)
                if stock is None:
                    stock = CentralWarehouseStock.objects.create(warehouse=warehouse, product=product)
                    stock_rows[product_id] = stock
                stock.is_active = True
                line_total = (quantity * unit_cost).quantize(Decimal("0.01"))
                receipt_item = CentralWarehouseReceiptItem.objects.create(
                    receipt=receipt, product=product, quantity=quantity, unit_cost=unit_cost, line_total=line_total,
                )
                previous_quantity = stock.on_hand_quantity
                new_quantity = previous_quantity + quantity
                stock.average_cost = (
                    (previous_quantity * stock.average_cost + quantity * unit_cost) / new_quantity
                ).quantize(Decimal("0.01")) if new_quantity else unit_cost
                stock.on_hand_quantity = new_quantity
                stock.save(update_fields=["average_cost", "on_hand_quantity", "is_active", "updated_at"])
                CentralWarehouseMovement.objects.create(
                    warehouse=warehouse,
                    product=product,
                    movement_type=CentralWarehouseMovement.MovementType.RECEIPT,
                    quantity_delta=quantity,
                    unit_cost=unit_cost,
                    reason=f"Réception fournisseur {receipt.receipt_number}",
                    occurred_at=received_at,
                    created_by=request.user,
                    receipt_item=receipt_item,
                )
        return Response(CentralWarehouseReceiptSerializer(receipt).data, status=status.HTTP_201_CREATED)


class CentralStockTransferViewSet(ScopedModelViewSet):
    queryset = CentralStockTransfer.objects.select_related(
        "destination_store", "created_by", "received_by",
    ).prefetch_related("items__product").all().order_by("-shipped_at", "-pk")
    serializer_class = CentralStockTransferSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("central_transfer_history", "central_transfer_receive"),
        "retrieve": any_permission("central_transfer_history", "central_transfer_create", "central_transfer_receive"),
        "create": any_permission("central_transfer_create"),
        "dispatch_transfer": ("central_transfer_create", "central_transfer_validate"),
        "receive": ("central_transfer_receive",),
    }
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if user.role != User.Role.OWNER:
            queryset = queryset.filter(destination_store_id__in=user.store_assignments.values_list("store_id", flat=True))
        store_id = self.request.query_params.get("store")
        if store_id:
            try:
                store_id = int(store_id)
            except (TypeError, ValueError):
                raise ValidationError({"store": "Identifiant de magasin invalide."})
            if not user_can_access_store(user, store_id):
                raise PermissionDenied("Vous n'avez pas accès à ce magasin.")
            queryset = queryset.filter(destination_store_id=store_id)
        start = self.request.query_params.get("from")
        end = self.request.query_params.get("to")
        product_id = self.request.query_params.get("product")
        if start:
            queryset = queryset.filter(shipped_at__gte=parse_store_date(start, "from"))
        if end:
            queryset = queryset.filter(shipped_at__lte=parse_store_date(end, "to", end_of_day=True))
        if product_id:
            try:
                queryset = queryset.filter(items__product_id=int(product_id))
            except (TypeError, ValueError):
                raise ValidationError({"product": "Identifiant de produit invalide."})
        return queryset.distinct()

    def create(self, request, *args, **kwargs):
        return Response({"detail": "Utilisez l'action dispatch pour créer un transfert."}, status=status.HTTP_405_METHOD_NOT_ALLOWED)

    @action(detail=False, methods=["post"], url_path="dispatch")
    def dispatch_transfer(self, request):
        data = request.data
        try:
            destination_id = int(data["destination_store"])
            reason = str(data.get("reason", "Approvisionnement du magasin")).strip()[:500]
            lines = data["items"]
            if not reason or not isinstance(lines, list) or not lines:
                raise ValueError
            quantities = {}
            for line in lines:
                product_id = int(line["product"])
                quantity = Decimal(str(line["quantity"]))
                if product_id <= 0 or not quantity.is_finite() or quantity <= 0 or quantity != quantity.quantize(Decimal("0.001")):
                    raise ValueError
                quantities[product_id] = quantities.get(product_id, Decimal("0")) + quantity
        except (KeyError, TypeError, ValueError, InvalidOperation):
            return Response({"detail": "Magasin destinataire, motif ou produits/quantités invalides."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            warehouse = get_central_warehouse(lock=True)
            destination = Store.objects.select_for_update().filter(pk=destination_id, status="active").first()
            if destination is None:
                return Response({"destination_store": "Magasin destinataire introuvable ou inactif."}, status=status.HTTP_400_BAD_REQUEST)
            if not user_can_access_store(request.user, destination):
                return Response({"detail": "Vous n'avez pas accès au magasin destinataire."}, status=status.HTTP_403_FORBIDDEN)
            products = {product.pk: product for product in Product.objects.filter(pk__in=sorted(quantities), status="active")}
            stocks = {
                row.product_id: row
                for row in CentralWarehouseStock.objects.select_for_update().filter(
                    warehouse=warehouse, product_id__in=sorted(quantities), is_active=True,
                ).order_by("product_id")
            }
            if len(products) != len(quantities) or len(stocks) != len(quantities):
                return Response({"items": "Un ou plusieurs produits ne sont pas disponibles dans le dépôt."}, status=status.HTTP_400_BAD_REQUEST)
            for product_id, quantity in quantities.items():
                if stocks[product_id].on_hand_quantity < quantity:
                    return Response({"items": f"Quantité centrale insuffisante pour {products[product_id].name}."}, status=status.HTTP_400_BAD_REQUEST)
            shipped_at = timezone.now()
            transfer = CentralStockTransfer.objects.create(
                warehouse=warehouse,
                destination_store=destination,
                reason=reason,
                shipped_at=shipped_at,
                created_by=request.user,
            )
            transfer.transfer_number = f"DC-T-{transfer.pk:08d}"
            transfer.save(update_fields=["transfer_number"])
            for product_id, quantity in quantities.items():
                stock = stocks[product_id]
                item = CentralStockTransferItem.objects.create(
                    transfer=transfer,
                    product=products[product_id],
                    quantity_sent=quantity,
                    unit_cost_snapshot=stock.average_cost,
                )
                stock.on_hand_quantity -= quantity
                stock.save(update_fields=["on_hand_quantity", "updated_at"])
                CentralWarehouseMovement.objects.create(
                    warehouse=warehouse,
                    product=products[product_id],
                    movement_type=CentralWarehouseMovement.MovementType.TRANSFER_OUT,
                    quantity_delta=-quantity,
                    unit_cost=stock.average_cost,
                    reason=f"Transfert {transfer.transfer_number} vers {destination.name}",
                    occurred_at=shipped_at,
                    created_by=request.user,
                    transfer_item=item,
                )
            ActivityLog.objects.create(
                store=destination,
                actor_user=request.user,
                action="central_stock_transfer_dispatched",
                entity_type="central_stock_transfer",
                entity_id=str(transfer.pk),
                summary=f"Transfert {transfer.transfer_number} expédié depuis le dépôt central.",
            )
        return Response(self.get_serializer(transfer).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="receive")
    def receive(self, request, pk=None):
        with transaction.atomic():
            transfer = CentralStockTransfer.objects.select_for_update().select_related("destination_store").filter(pk=pk).first()
            if transfer is None:
                return Response({"detail": "Transfert central introuvable."}, status=status.HTTP_404_NOT_FOUND)
            if transfer.status != CentralStockTransfer.Status.IN_TRANSIT:
                return Response({"detail": "Ce transfert a déjà été réceptionné."}, status=status.HTTP_409_CONFLICT)
            if not user_can_access_store(request.user, transfer.destination_store):
                return Response({"detail": "Vous ne pouvez pas réceptionner pour ce magasin."}, status=status.HTTP_403_FORBIDDEN)
            store = Store.objects.select_for_update().get(pk=transfer.destination_store_id, status="active")
            items = list(transfer.items.select_for_update().select_related("product").order_by("product_id"))
            stocks = {
                row.product_id: row
                for row in StoreProduct.objects.select_for_update().filter(
                    store=store, product_id__in=[item.product_id for item in items],
                ).order_by("product_id")
            }
            if any(not row.is_active for row in stocks.values()):
                return Response({"detail": "Un produit est désactivé dans ce magasin."}, status=status.HTTP_400_BAD_REQUEST)
            received_at = timezone.now()
            for item in items:
                stock = stocks.get(item.product_id)
                if stock is None:
                    stock = StoreProduct.objects.create(
                        store=store,
                        product=item.product,
                        on_hand_quantity=Decimal("0"),
                        average_cost=item.unit_cost_snapshot,
                    )
                    stocks[item.product_id] = stock
                previous_quantity = stock.on_hand_quantity
                new_quantity = previous_quantity + item.quantity_sent
                if stock.average_cost == 0:
                    stock.average_cost = item.unit_cost_snapshot
                elif new_quantity:
                    stock.average_cost = (
                        (previous_quantity * stock.average_cost + item.quantity_sent * item.unit_cost_snapshot) / new_quantity
                    ).quantize(Decimal("0.01"))
                stock.on_hand_quantity = new_quantity
                stock.save(update_fields=["on_hand_quantity", "average_cost", "updated_at"])
                item.quantity_received = item.quantity_sent
                item.save(update_fields=["quantity_received"])
                StockMovement.objects.create(
                    store=store,
                    product=item.product,
                    movement_type=StockMovement.MovementType.TRANSFER_IN,
                    quantity_delta=item.quantity_sent,
                    unit_cost=item.unit_cost_snapshot,
                    reason=f"Réception du transfert central {transfer.transfer_number}.",
                    occurred_at=received_at,
                    created_by=request.user,
                )
            transfer.status = CentralStockTransfer.Status.RECEIVED
            transfer.received_at = received_at
            transfer.received_by = request.user
            transfer.save(update_fields=["status", "received_at", "received_by", "updated_at"])
            ActivityLog.objects.create(
                store=store,
                actor_user=request.user,
                action="central_stock_transfer_received",
                entity_type="central_stock_transfer",
                entity_id=str(transfer.pk),
                summary=f"Transfert {transfer.transfer_number} réceptionné depuis le dépôt central.",
            )
        return Response(self.get_serializer(transfer).data)
class StockTransferViewSet(ScopedModelViewSet):
    queryset = StockTransfer.objects.select_related(
        "source_store",
        "destination_store",
        "created_by",
        "received_by",
    ).prefetch_related("items__product").all().order_by("-shipped_at")
    serializer_class = StockTransferSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("stock_view", "stock_movements_view", "stock_manage"),
        "retrieve": any_permission("stock_view", "stock_movements_view", "stock_manage"),
        "create": any_permission("stock_exit", "stock_manage"),
        "dispatch_transfer": any_permission("stock_exit", "stock_manage"),
        "receive": any_permission("stock_entry", "stock_manage"),
    }
    http_method_names = ["get", "post", "head", "options"]

    def create(self, request, *args, **kwargs):
        return Response(
            {"detail": "Utilisez le point d’expédition pour créer un transfert."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=False, methods=["post"], url_path="dispatch")
    def dispatch_transfer(self, request):
        data = request.data
        items = data.get("items")
        if items is None:
            items = [data]
        if not isinstance(items, list) or not items:
            return Response({"items": "Ajoutez au moins un produit au transfert."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            source_id = int(data["source_store"])
            destination_id = int(data["destination_store"])
            if source_id == destination_id:
                return Response(
                    {"destination_store": "Le magasin de destination doit être différent du magasin source."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            reason = str(data["reason"]).strip()
            if not reason or len(reason) > 450:
                return Response({"reason": "Un motif de 1 à 450 caractères est requis."}, status=status.HTTP_400_BAD_REQUEST)

            quantities = {}
            for item in items:
                if not isinstance(item, dict):
                    return Response({"items": "Chaque ligne doit contenir un produit et une quantité."}, status=status.HTTP_400_BAD_REQUEST)
                product_id = int(item["product"])
                quantity = Decimal(str(item["quantity"]))
                if (
                    product_id <= 0
                    or not quantity.is_finite()
                    or quantity <= 0
                    or quantity != quantity.quantize(Decimal("0.001"))
                    or quantity >= Decimal("1000000000000000")
                ):
                    return Response({"items": "Les produits et quantités doivent être valides et positifs."}, status=status.HTTP_400_BAD_REQUEST)
                quantities[product_id] = quantities.get(product_id, Decimal("0")) + quantity
        except (KeyError, TypeError, ValueError, InvalidOperation):
            return Response({"detail": "Les données du transfert sont invalides."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            locked_stores = list(
                Store.objects.select_for_update()
                .filter(pk__in=sorted((source_id, destination_id)), status="active")
                .order_by("pk")
            )
            stores = {store.pk: store for store in locked_stores}
            if source_id not in stores or destination_id not in stores:
                return Response({"store": "Les magasins source et destination doivent être actifs."}, status=status.HTTP_400_BAD_REQUEST)
            source_store = stores[source_id]
            destination_store = stores[destination_id]
            if not (
                can_manage_stock(request.user, source_store, permission="stock_exit")
                and can_manage_stock(request.user, destination_store, permission="stock_entry")
            ):
                return Response({"detail": "Vous n’êtes pas autorisé à gérer le stock de ces magasins."}, status=status.HTTP_403_FORBIDDEN)

            products = {
                product.pk: product
                for product in Product.objects.filter(pk__in=sorted(quantities), status="active")
            }
            if len(products) != len(quantities):
                return Response({"items": "Un ou plusieurs produits sont introuvables ou inactifs."}, status=status.HTTP_400_BAD_REQUEST)

            stocks = {
                stock.product_id: stock
                for stock in StoreProduct.objects.select_for_update()
                .filter(store_id=source_id, product_id__in=sorted(quantities))
                .order_by("product_id")
            }
            if len(stocks) != len(quantities):
                return Response({"items": "Un ou plusieurs produits ne sont pas suivis dans le magasin source."}, status=status.HTTP_400_BAD_REQUEST)
            for product_id, quantity in quantities.items():
                if stocks[product_id].on_hand_quantity < quantity:
                    return Response(
                        {"items": f"Stock insuffisant pour {products[product_id].name}."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            shipped_at = timezone.now()
            transfer = StockTransfer.objects.create(
                source_store=source_store,
                destination_store=destination_store,
                transfer_number=next_document_number(source_store, "transfer", f"{source_store.invoice_prefix}-T"),
                status=StockTransfer.Status.IN_TRANSIT,
                reason=reason,
                shipped_at=shipped_at,
                created_by=request.user,
            )
            for product_id, quantity in quantities.items():
                product = products[product_id]
                stock = stocks[product_id]
                transfer_item = StockTransferItem.objects.create(
                    transfer=transfer,
                    product=product,
                    quantity_sent=quantity,
                    unit_cost_snapshot=stock.average_cost,
                )
                stock.on_hand_quantity -= quantity
                stock.save(update_fields=["on_hand_quantity", "updated_at"])
                StockMovement.objects.create(
                    store=source_store,
                    product=product,
                    movement_type=StockMovement.MovementType.TRANSFER_OUT,
                    quantity_delta=-quantity,
                    unit_cost=stock.average_cost,
                    reason=reason,
                    occurred_at=shipped_at,
                    created_by=request.user,
                    transfer_item=transfer_item,
                )
            ActivityLog.objects.create(
                store=source_store,
                actor_user=request.user,
                action="stock_transfer_dispatched",
                entity_type="stock_transfer",
                entity_id=str(transfer.pk),
                summary=f"Transfert {transfer.transfer_number} expédié vers {destination_store.name}.",
            )

        return Response(self.get_serializer(transfer).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="receive")
    def receive(self, request, pk=None):
        with transaction.atomic():
            transfer = (
                StockTransfer.objects.select_for_update()
                .select_related("source_store", "destination_store")
                .filter(pk=pk)
                .first()
            )
            if transfer is None:
                return Response({"detail": "Transfert introuvable."}, status=status.HTTP_404_NOT_FOUND)
            if transfer.status != StockTransfer.Status.IN_TRANSIT:
                return Response({"detail": "Ce transfert n’est plus en transit."}, status=status.HTTP_409_CONFLICT)
            if not can_manage_stock(request.user, transfer.destination_store, permission="stock_entry"):
                return Response({"detail": "Vous n’êtes pas autorisé à réceptionner le stock de ce magasin."}, status=status.HTTP_403_FORBIDDEN)

            Store.objects.select_for_update().get(pk=transfer.destination_store_id)
            received_at = timezone.now()
            items = list(
                transfer.items.select_for_update().select_related("product").order_by("product_id")
            )
            existing_stocks = {
                stock.product_id: stock
                for stock in StoreProduct.objects.select_for_update()
                .filter(store_id=transfer.destination_store_id, product_id__in=[item.product_id for item in items])
                .order_by("product_id")
            }
            if any(not stock.is_active for stock in existing_stocks.values()):
                return Response(
                    {"detail": "Un produit est désactivé dans le magasin destinataire."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            stocks = dict(existing_stocks)
            for item in items:
                if item.product_id not in stocks:
                    stock, _ = StoreProduct.objects.select_for_update().get_or_create(
                        store=transfer.destination_store,
                        product=item.product,
                        defaults={
                            "on_hand_quantity": Decimal("0"),
                            "average_cost": item.unit_cost_snapshot,
                        },
                    )
                    stocks[item.product_id] = stock

            for item in items:
                stock = stocks[item.product_id]
                stock.on_hand_quantity += item.quantity_sent
                if stock.average_cost == 0:
                    stock.average_cost = item.unit_cost_snapshot
                stock.save(update_fields=["on_hand_quantity", "average_cost", "updated_at"])
                item.quantity_received = item.quantity_sent
                item.save(update_fields=["quantity_received"])
                StockMovement.objects.create(
                    store=transfer.destination_store,
                    product=item.product,
                    movement_type=StockMovement.MovementType.TRANSFER_IN,
                    quantity_delta=item.quantity_sent,
                    unit_cost=item.unit_cost_snapshot,
                    reason=f"Réception du transfert {transfer.transfer_number}.",
                    occurred_at=received_at,
                    created_by=request.user,
                    transfer_item=item,
                )

            transfer.status = StockTransfer.Status.RECEIVED
            transfer.received_at = received_at
            transfer.received_by = request.user
            transfer.save(update_fields=["status", "received_at", "received_by", "updated_at"])
            ActivityLog.objects.create(
                store=transfer.destination_store,
                actor_user=request.user,
                action="stock_transfer_received",
                entity_type="stock_transfer",
                entity_id=str(transfer.pk),
                summary=f"Transfert {transfer.transfer_number} reçu.",
            )

        return Response(self.get_serializer(transfer).data)


class InventoryCountViewSet(ScopedModelViewSet):
    queryset = InventoryCount.objects.select_related(
        "store",
        "created_by",
        "validated_by",
    ).prefetch_related("lines__product").all().order_by("-started_at")
    serializer_class = InventoryCountSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("inventory_count", "inventory_validate", "stock_view", "stock_manage"),
        "retrieve": any_permission("inventory_count", "inventory_validate", "stock_view", "stock_manage"),
        "create": any_permission("inventory_validate", "stock_manage"),
        "record": any_permission("inventory_validate", "stock_manage"),
    }
    http_method_names = ["get", "post", "head", "options"]

    def create(self, request, *args, **kwargs):
        return Response(
            {"detail": "Utilisez le point de validation pour enregistrer un inventaire."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=False, methods=["post"], url_path="record")
    def record(self, request):
        data = request.data
        items = data.get("items")
        if items is None:
            items = [data]
        if not isinstance(items, list) or not items:
            return Response({"items": "Ajoutez au moins un produit au comptage."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            store_id = int(data["store"])
            reason = str(data.get("reason", data.get("notes", ""))).strip()
            quantities = {}
            for item in items:
                if not isinstance(item, dict):
                    return Response({"items": "Chaque ligne doit contenir un produit et une quantité comptée."}, status=status.HTTP_400_BAD_REQUEST)
                product_id = int(item["product"])
                quantity = Decimal(str(item["counted_quantity"]))
                if (
                    product_id <= 0
                    or not quantity.is_finite()
                    or quantity < 0
                    or quantity != quantity.quantize(Decimal("0.001"))
                    or quantity >= Decimal("1000000000000000")
                ):
                    return Response({"items": "Les produits et quantités comptées doivent être valides."}, status=status.HTTP_400_BAD_REQUEST)
                if product_id in quantities:
                    return Response({"items": "Un produit ne peut apparaître qu’une fois par comptage."}, status=status.HTTP_400_BAD_REQUEST)
                quantities[product_id] = quantity
            if len(reason) > 500:
                return Response({"reason": "Le motif ne peut pas dépasser 500 caractères."}, status=status.HTTP_400_BAD_REQUEST)
        except (KeyError, TypeError, ValueError, InvalidOperation):
            return Response({"detail": "Les données de l’inventaire sont invalides."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            try:
                store = Store.objects.select_for_update().get(pk=store_id, status="active")
            except Store.DoesNotExist:
                return Response({"store": "Magasin actif introuvable."}, status=status.HTTP_400_BAD_REQUEST)
            if not can_manage_stock(request.user, store, permission="inventory_validate"):
                return Response({"detail": "Vous n’êtes pas autorisé à valider un inventaire dans ce magasin."}, status=status.HTTP_403_FORBIDDEN)
            products = {
                product.pk: product
                for product in Product.objects.filter(pk__in=sorted(quantities), status="active")
            }
            if len(products) != len(quantities):
                return Response({"items": "Un ou plusieurs produits sont introuvables ou inactifs."}, status=status.HTTP_400_BAD_REQUEST)

            stocks = {}
            for product_id in sorted(quantities):
                stock, _ = StoreProduct.objects.select_for_update().get_or_create(
                    store=store,
                    product_id=product_id,
                    defaults={"on_hand_quantity": Decimal("0")},
                )
                if not stock.is_active:
                    return Response({"items": "Un produit est désactivé dans ce magasin."}, status=status.HTTP_400_BAD_REQUEST)
                stocks[product_id] = stock

            counted_at = timezone.now()
            inventory_count = InventoryCount.objects.create(
                store=store,
                count_number=next_document_number(store, "inventory", f"{store.invoice_prefix}-I"),
                status=InventoryCount.Status.COMPLETED,
                started_at=counted_at,
                completed_at=counted_at,
                created_by=request.user,
                validated_by=request.user,
                validated_at=counted_at,
                notes=reason,
            )
            for product_id, counted_quantity in quantities.items():
                product = products[product_id]
                stock = stocks[product_id]
                difference = counted_quantity - stock.on_hand_quantity
                line = InventoryCountLine.objects.create(
                    inventory_count=inventory_count,
                    product=product,
                    expected_quantity=stock.on_hand_quantity,
                    counted_quantity=counted_quantity,
                    difference_quantity=difference,
                    reason=reason or None,
                )
                if difference == 0:
                    continue
                stock.on_hand_quantity = counted_quantity
                stock.save(update_fields=["on_hand_quantity", "updated_at"])
                StockMovement.objects.create(
                    store=store,
                    product=product,
                    movement_type=StockMovement.MovementType.INVENTORY,
                    quantity_delta=difference,
                    unit_cost=stock.average_cost,
                    reason=reason or f"Inventaire {inventory_count.count_number}",
                    occurred_at=counted_at,
                    created_by=request.user,
                    inventory_count_line=line,
                )
            ActivityLog.objects.create(
                store=store,
                actor_user=request.user,
                action="inventory_count_completed",
                entity_type="inventory_count",
                entity_id=str(inventory_count.pk),
                summary=f"Inventaire {inventory_count.count_number} validé.",
            )

        return Response(self.get_serializer(inventory_count).data, status=status.HTTP_201_CREATED)


class ExpenseCategoryViewSet(ScopedModelViewSet):
    queryset = ExpenseCategory.objects.all().order_by("name")
    serializer_class = ExpenseCategorySerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("expenses_view", "expenses_manage"),
        "retrieve": any_permission("expenses_view", "expenses_manage"),
        "create": any_permission("expenses_create", "expenses_manage"),
        "update": any_permission("expenses_update", "expenses_manage"),
        "partial_update": any_permission("expenses_update", "expenses_manage"),
        "destroy": any_permission("expenses_delete", "expenses_manage"),
    }


class ExpenseViewSet(ScopedModelViewSet):
    queryset = Expense.objects.select_related("store", "category", "created_by").all().order_by("-occurred_at")
    serializer_class = ExpenseSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("expenses_view", "expenses_manage"),
        "retrieve": any_permission("expenses_view", "expenses_manage"),
        "create": any_permission("expenses_create", "expenses_manage"),
        "record": any_permission("expenses_create", "expenses_manage"),
        "update": any_permission("expenses_update", "expenses_manage"),
        "partial_update": any_permission("expenses_update", "expenses_manage"),
        "destroy": any_permission("expenses_delete", "expenses_manage"),
    }
    http_method_names = ["get", "post", "head", "options"]

    def create(self, request, *args, **kwargs):
        return Response(
            {"detail": "Utilisez le point d’enregistrement des dépenses."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=False, methods=["post"], url_path="record")
    def record(self, request):
        data = request.data
        try:
            amount = Decimal(str(data["amount"]))
            if amount <= 0:
                raise InvalidOperation
            with transaction.atomic():
                store = Store.objects.select_for_update().get(pk=data["store"], status="active")
                if not user_can_access_store(request.user, store):
                    return Response({"detail": "Vous n’avez pas accès à ce magasin."}, status=status.HTTP_403_FORBIDDEN)
                category, _ = ExpenseCategory.objects.get_or_create(name=str(data["category"]).strip())
                approved = data.get("status") in ("Validée", "approved", "paid")
                method = data.get("method")
                if method not in Payment.Method.values:
                    return Response({"method": "Mode de paiement invalide."}, status=status.HTTP_400_BAD_REQUEST)
                cash_session = None
                if approved and method == Payment.Method.CASH:
                    cash_session = CashSession.objects.select_for_update().filter(
                        store=store,
                        status=CashSession.Status.OPEN,
                    ).first()
                    if cash_session is None:
                        return Response(
                            {"cash_session": "Ouvrez une session de caisse avant une dépense payée en espèces."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                expense_number = f"{store.invoice_prefix}-D{store.next_expense_no:05d}"
                store.next_expense_no += 1
                store.save(update_fields=["next_expense_no"])
                expense = Expense.objects.create(
                    store=store,
                    expense_number=expense_number,
                    category=category,
                    description=str(data["description"]).strip(),
                    amount=amount,
                    status=Expense.Status.PAID if approved else Expense.Status.PENDING,
                    occurred_at=data.get("occurred_at") or timezone.now(),
                    created_by=request.user,
                    approved_by=request.user if approved else None,
                    approved_at=timezone.now() if approved else None,
                )
                Payment.objects.create(
                    store=store,
                    direction=Payment.Direction.OUT,
                    method=method,
                    amount=amount,
                    reference=data.get("reference") or None,
                    status=Payment.Status.CONFIRMED if approved else Payment.Status.PENDING,
                    paid_at=expense.occurred_at,
                    expense=expense,
                    cash_session=cash_session,
                    recorded_by=request.user,
                    verified_by=request.user if approved else None,
                    verified_at=timezone.now() if approved else None,
                )
        except (KeyError, ValueError, InvalidOperation, Store.DoesNotExist):
            return Response({"detail": "Les données de la dépense sont invalides."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(ExpenseSerializer(expense).data, status=status.HTTP_201_CREATED)


class PaymentViewSet(ScopedModelViewSet):
    queryset = Payment.objects.select_related("store", "sale", "purchase", "expense").all().order_by("-paid_at")
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("payments_view", "sales_view", "sales_history", "reports_view", "customers_view", "purchases_view", "purchases_manage", "expenses_view", "expenses_manage"),
        "retrieve": any_permission("payments_view", "sales_view", "sales_history", "reports_view", "customers_view", "purchases_view", "purchases_manage", "expenses_view", "expenses_manage"),
        "record": any_permission("payments_record", "customers_manage", "purchases_manage"),
        "create": any_permission("credit_approve"),
        "update": any_permission("payments_verify", "payments_update", "customers_manage", "purchases_manage"),
        "partial_update": any_permission("payments_verify", "payments_update", "customers_manage", "purchases_manage"),
    }
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if (
            user.role != User.Role.OWNER
            and not user.has_perm("stockmanager.sales_other_cashiers")
            and not user.has_perm("stockmanager.reports_view")
        ):
            queryset = queryset.filter(Q(sale__isnull=True) | Q(sale__cashier=user))
        return queryset

    def create(self, request, *args, **kwargs):
        return Response(
            {"detail": "Utilisez le point de paiement pour enregistrer un règlement."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def update(self, request, *args, **kwargs):
        if set(request.data) - {"status", "verification_note"}:
            return Response(
                {"detail": "Seul le statut de vérification d’un paiement peut être modifié."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            with transaction.atomic():
                payment = Payment.objects.select_for_update().get(pk=kwargs["pk"])
                if not user_can_access_store(request.user, payment.store):
                    return Response({"detail": "Vous n’avez pas accès à ce magasin."}, status=status.HTTP_403_FORBIDDEN)
                if payment.status != Payment.Status.PENDING:
                    return Response(
                        {"detail": "Seul un paiement en attente peut être vérifié."},
                        status=status.HTTP_409_CONFLICT,
                    )
                new_status = request.data.get("status")
                if new_status not in (Payment.Status.CONFIRMED, Payment.Status.REJECTED):
                    return Response({"status": "Statut de vérification invalide."}, status=status.HTTP_400_BAD_REQUEST)
                now = timezone.now()
                payment.status = new_status
                payment.verification_note = request.data.get("verification_note") or None
                payment.verified_by = request.user
                payment.verified_at = now
                payment.save(update_fields=["status", "verification_note", "verified_by", "verified_at", "updated_at"])
                if new_status == Payment.Status.CONFIRMED and payment.sale_id:
                    paid_total = payment.sale.payments.filter(status=Payment.Status.CONFIRMED).aggregate(
                        total=Sum("amount"),
                    )["total"] or Decimal("0")
                    if paid_total >= payment.sale.total_amount:
                        Sale.objects.filter(pk=payment.sale_id).update(
                            credit_status=Sale.CreditStatus.NONE,
                            updated_at=now,
                        )
                ActivityLog.objects.create(
                    store=payment.store,
                    actor_user=request.user,
                    action=f"payment_{new_status}",
                    entity_type="payment",
                    entity_id=str(payment.pk),
                    summary=f"Paiement {payment.pk} {payment.get_status_display().lower()}.",
                )
        except (Payment.DoesNotExist, ValueError):
            return Response({"detail": "Paiement introuvable."}, status=status.HTTP_404_NOT_FOUND)
        return Response(self.get_serializer(payment).data)

    @action(detail=False, methods=["post"], url_path="record")
    def record(self, request):
        data = request.data
        try:
            amount = Decimal(str(data["amount"]))
            method = data["method"]
            if method not in Payment.Method.values:
                return Response({"method": "Mode de paiement invalide."}, status=status.HTTP_400_BAD_REQUEST)
            requested_status = data.get("status")
            if requested_status not in (
                None,
                "",
                Payment.Status.PENDING,
                Payment.Status.CONFIRMED,
                "À vérifier",
                "Confirmé",
            ):
                return Response({"status": "Statut de paiement invalide."}, status=status.HTTP_400_BAD_REQUEST)
            reference = str(data.get("reference") or "").strip()
            if method in (
                Payment.Method.MVOLA,
                Payment.Method.ORANGE_MONEY,
                Payment.Method.AIRTEL_MONEY,
                Payment.Method.BANK_TRANSFER,
                Payment.Method.CHEQUE,
            ) and reference in ("", "—", "-"):
                return Response({"reference": "Une référence est requise pour ce mode de paiement."}, status=status.HTTP_400_BAD_REQUEST)
            if method == Payment.Method.CASH and requested_status in (Payment.Status.PENDING, "À vérifier"):
                return Response({"status": "Un paiement en espèces ne peut pas rester en attente."}, status=status.HTTP_400_BAD_REQUEST)
            with transaction.atomic():
                sale = Sale.objects.select_for_update().select_related("store", "customer").get(
                    sale_number=data["sale"],
                    store_id=data["store"],
                )
                if not user_can_access_store(request.user, sale.store):
                    return Response({"detail": "Vous n’avez pas accès à ce magasin."}, status=status.HTTP_403_FORBIDDEN)
                if sale.credit_status not in (Sale.CreditStatus.OPEN, Sale.CreditStatus.DISPUTED):
                    return Response({"sale": "Cette vente n’accepte plus de paiement."}, status=status.HTTP_400_BAD_REQUEST)
                paid_total = sale.payments.filter(status=Payment.Status.CONFIRMED).aggregate(
                    total=Sum("amount"),
                )["total"] or Decimal("0")
                if amount <= 0 or paid_total + amount > sale.total_amount:
                    return Response({"amount": "Montant de paiement invalide."}, status=status.HTTP_400_BAD_REQUEST)
                method = data["method"]
                payment_status = Payment.Status.PENDING if requested_status in ("À vérifier", Payment.Status.PENDING) else Payment.Status.CONFIRMED
                now = timezone.now()
                session = None
                if method == Payment.Method.CASH:
                    session = CashSession.objects.select_for_update().filter(
                        store=sale.store,
                        status=CashSession.Status.OPEN,
                    ).first()
                    if session is None:
                        return Response(
                            {"cash_session": "Ouvrez une session de caisse avant d’enregistrer un paiement en espèces."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                payment = Payment.objects.create(
                    store=sale.store,
                    direction=Payment.Direction.IN,
                    method=method,
                    amount=amount,
                    reference=data.get("reference") or None,
                    status=payment_status,
                    paid_at=now,
                    customer=sale.customer,
                    sale=sale,
                    cash_session=session,
                    recorded_by=request.user,
                    verified_by=request.user if payment_status == Payment.Status.CONFIRMED else None,
                    verified_at=now if payment_status == Payment.Status.CONFIRMED else None,
                )
                if payment_status == Payment.Status.CONFIRMED and paid_total + amount == sale.total_amount:
                    sale.credit_status = Sale.CreditStatus.NONE
                    sale.save(update_fields=["credit_status", "updated_at"])
        except (KeyError, ValueError, InvalidOperation, Sale.DoesNotExist):
            return Response({"detail": "Les données du paiement sont invalides."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(PaymentSerializer(payment).data, status=status.HTTP_201_CREATED)


class CashMovementViewSet(ScopedModelViewSet):
    queryset = CashMovement.objects.select_related("cash_session", "created_by").all().order_by("-occurred_at")
    serializer_class = CashMovementSerializer
    http_method_names = ["get", "post", "head", "options"]
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("cash_own_view", "cash_other_view", "cash_manage"),
        "retrieve": any_permission("cash_own_view", "cash_other_view", "cash_manage"),
        "create": any_permission("cash_record_in", "cash_record_out", "cash_manage"),
    }

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if (
            user.role != User.Role.OWNER
            and not user.has_perm("stockmanager.cash_other_view")
            and not user.has_perm("stockmanager.cash_manage")
        ):
            queryset = queryset.filter(cash_session__opened_by=user)
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data["amount"] <= 0:
            return Response({"amount": "Le montant du mouvement doit être supérieur à zéro."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            session = CashSession.objects.select_for_update().filter(
                pk=serializer.validated_data["cash_session"].pk,
                status=CashSession.Status.OPEN,
            ).select_related("store").first()
            if session is None:
                return Response({"cash_session": "Une session de caisse ouverte est requise."}, status=status.HTTP_400_BAD_REQUEST)
            if timezone.localdate(session.opened_at) != timezone.localdate():
                return Response(
                    {"cash_session": "Clôturez la session de la veille avant d’enregistrer un mouvement."},
                    status=status.HTTP_409_CONFLICT,
                )
            if not user_can_access_store(request.user, session.store):
                return Response({"detail": "Vous n’avez pas accès à cette caisse."}, status=status.HTTP_403_FORBIDDEN)
            self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class ActivityLogViewSet(ScopedModelViewSet):
    queryset = ActivityLog.objects.select_related("store", "actor_user").all().order_by("-created_at")
    serializer_class = ActivityLogSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("reports_view", "reports_export"),
        "retrieve": any_permission("reports_view", "reports_export"),
    }
    http_method_names = ["get", "head", "options"]

    def perform_create(self, serializer):
        store = serializer.validated_data.get("store")
        if store and not user_can_access_store(self.request.user, store):
            raise PermissionDenied("Vous n’avez pas accès à ce magasin.")
        serializer.save(actor_user=self.request.user)


class AlertNotificationViewSet(ScopedModelViewSet):
    queryset = AlertNotification.objects.select_related("store").all().order_by("-is_active", "is_read", "-created_at")
    serializer_class = AlertNotificationSerializer
    http_method_names = ["get", "patch", "post", "head", "options"]
    permission_map = {
        "list": any_permission("dashboard_view"),
        "retrieve": any_permission("dashboard_view"),
        "partial_update": any_permission("dashboard_view"),
        "mark_all_read": any_permission("dashboard_view"),
    }

    def get_queryset(self):
        return super().get_queryset().filter(recipient=self.request.user)

    def list(self, request, *args, **kwargs):
        self.get_queryset()
        synchronize_user_alerts(request.user)
        return super().list(request, *args, **kwargs)

    def perform_update(self, serializer):
        serializer.save()

    @action(detail=False, methods=["post"], url_path="mark-all-read")
    def mark_all_read(self, request):
        self.get_queryset()
        synchronize_user_alerts(request.user)
        queryset = self.filter_queryset(self.get_queryset()).filter(is_active=True, is_read=False)
        count = queryset.update(is_read=True, updated_at=timezone.now())
        return Response({"updated": count})


class BusinessSettingsViewSet(ScopedModelViewSet):
    queryset = BusinessSettings.objects.all()
    serializer_class = BusinessSettingsSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    http_method_names = ["get", "patch", "head", "options"]
    permission_map = {
        "list": any_permission("settings_view", "settings_business_update", "settings_cash_update", "stores_manage"),
        "retrieve": any_permission("settings_view", "settings_business_update", "settings_cash_update", "stores_manage"),
        "partial_update": any_permission("settings_business_update", "settings_cash_update", "stores_manage"),
    }

    def get_object(self):
        obj, _ = BusinessSettings.objects.get_or_create(id=1, defaults={"name": "StockManager"})
        return obj


class UserStoreViewSet(ScopedModelViewSet):
    queryset = UserStore.objects.select_related("user", "store").all()
    serializer_class = UserStoreSerializer
    lookup_field = "user_id"
    http_method_names = ["get", "post", "delete", "head", "options"]
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("users_view", "users_assign_roles", "users_manage"),
        "retrieve": any_permission("users_view", "users_assign_roles", "users_manage"),
        "create": any_permission("users_assign_roles", "users_manage"),
        "destroy": any_permission("users_assign_roles", "users_manage"),
    }

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if user.role != User.Role.OWNER:
            assigned_store_ids = user.store_assignments.values_list("store_id", flat=True)
            queryset = queryset.filter(
                store_id__in=assigned_store_ids,
                user__store_assignments__store_id__in=assigned_store_ids,
            ).distinct()
        store_id = self.request.query_params.get("store")
        if store_id:
            try:
                store_id = int(store_id)
            except (TypeError, ValueError):
                raise ValidationError({"store": "Identifiant de magasin invalide."})
            if not user_can_access_store(user, store_id):
                raise PermissionDenied("Vous n’avez pas accès à ce magasin.")
            queryset = queryset.filter(store_id=store_id)
        return queryset

    def get_object(self):
        store_id = self.request.query_params.get("store")
        if not store_id:
            raise NotFound("L’identifiant du magasin est requis.")
        return get_object_or_404(self.filter_queryset(self.get_queryset()), user_id=self.kwargs["pk"], store_id=store_id)


class CentralInboundTransferViewSet(ScopedModelViewSet):
    queryset = CentralInboundTransfer.objects.select_related(
        "warehouse", "source_store", "created_by", "received_by",
    ).prefetch_related("items__product").all().order_by("-shipped_at", "-pk")
    serializer_class = CentralInboundTransferSerializer
    permission_classes = [IsAuthenticated, HasResourcePermission]
    permission_map = {
        "list": any_permission("stock_view", "central_transfer_receive"),
        "retrieve": any_permission("stock_view", "central_transfer_receive"),
        "create": any_permission("stock_exit", "stock_manage"),
        "dispatch_transfer": any_permission("stock_exit", "stock_manage"),
        "receive": ("central_transfer_receive",),
    }
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if user.role != User.Role.OWNER:
            queryset = queryset.filter(source_store_id__in=user.store_assignments.values_list("store_id", flat=True))
        store_id = self.request.query_params.get("store")
        if store_id:
            try:
                store_id = int(store_id)
            except (TypeError, ValueError):
                raise ValidationError({"store": "Identifiant de magasin invalide."})
            if not user_can_access_store(user, store_id):
                raise PermissionDenied("Vous n’avez pas accès à ce magasin.")
            queryset = queryset.filter(source_store_id=store_id)
        return queryset

    def create(self, request, *args, **kwargs):
        return Response({"detail": "Utilisez l’action dispatch pour créer un transfert."}, status=status.HTTP_405_METHOD_NOT_ALLOWED)

    @action(detail=False, methods=["post"], url_path="dispatch")
    def dispatch_transfer(self, request):
        try:
            source_id = int(request.data["source_store"])
            reason = str(request.data.get("reason", "")).strip()
            lines = request.data["items"]
            if not reason or len(reason) > 500 or not isinstance(lines, list) or not lines:
                raise ValueError
            quantities = {}
            for line in lines:
                product_id = int(line["product"])
                quantity = Decimal(str(line["quantity"]))
                if (
                    product_id <= 0 or not quantity.is_finite() or quantity <= 0
                    or quantity != quantity.quantize(Decimal("0.001"))
                    or quantity >= Decimal("1000000000000000")
                ):
                    raise ValueError
                quantities[product_id] = quantities.get(product_id, Decimal("0")) + quantity
        except (KeyError, TypeError, ValueError, InvalidOperation):
            raise ValidationError({"detail": "Magasin source, motif ou produits/quantités invalides."})

        with transaction.atomic():
            source = Store.objects.select_for_update().filter(pk=source_id, status="active").first()
            if source is None:
                raise ValidationError({"source_store": "Magasin source introuvable ou inactif."})
            if not can_manage_stock(request.user, source, permission="stock_exit"):
                raise PermissionDenied("Vous n’êtes pas autorisé à gérer le stock de ce magasin.")
            products = {
                product.pk: product
                for product in Product.objects.filter(pk__in=sorted(quantities), status="active")
            }
            if len(products) != len(quantities):
                raise ValidationError({"items": "Un ou plusieurs produits sont introuvables ou inactifs."})
            stocks = {
                stock.product_id: stock
                for stock in StoreProduct.objects.select_for_update().filter(
                    store=source, product_id__in=sorted(quantities), is_active=True,
                ).order_by("product_id")
            }
            if len(stocks) != len(quantities):
                raise ValidationError({"items": "Un ou plusieurs produits ne sont pas affectés au magasin source."})
            if any(stocks[product_id].on_hand_quantity < quantity for product_id, quantity in quantities.items()):
                raise ValidationError({"items": "Le stock disponible est insuffisant pour ce transfert."})

            warehouse = get_central_warehouse(lock=True)
            shipped_at = timezone.now()
            transfer = CentralInboundTransfer.objects.create(
                warehouse=warehouse,
                source_store=source,
                reason=reason,
                shipped_at=shipped_at,
                created_by=request.user,
            )
            transfer.transfer_number = f"DC-RE-{transfer.pk:08d}"
            transfer.save(update_fields=["transfer_number"])
            for product_id, quantity in quantities.items():
                product = products[product_id]
                stock = stocks[product_id]
                CentralInboundTransferItem.objects.create(
                    transfer=transfer,
                    product=product,
                    quantity_sent=quantity,
                    unit_cost_snapshot=stock.average_cost,
                )
                stock.on_hand_quantity -= quantity
                stock.save(update_fields=["on_hand_quantity", "updated_at"])
                StockMovement.objects.create(
                    store=source,
                    product=product,
                    movement_type=StockMovement.MovementType.TRANSFER_OUT,
                    quantity_delta=-quantity,
                    unit_cost=stock.average_cost,
                    reason=f"Transfert {transfer.transfer_number} vers le dépôt central. {reason}",
                    occurred_at=shipped_at,
                    created_by=request.user,
                )
            ActivityLog.objects.create(
                store=source,
                actor_user=request.user,
                action="central_inbound_transfer_dispatched",
                entity_type="central_inbound_transfer",
                entity_id=str(transfer.pk),
                summary=f"Transfert {transfer.transfer_number} expédié vers le dépôt central.",
            )
        return Response(self.get_serializer(transfer).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="receive")
    def receive(self, request, pk=None):
        with transaction.atomic():
            transfer = CentralInboundTransfer.objects.select_for_update().select_related(
                "source_store", "warehouse",
            ).filter(pk=pk).first()
            if transfer is None:
                return Response({"detail": "Transfert entrant introuvable."}, status=status.HTTP_404_NOT_FOUND)
            if transfer.status != CentralInboundTransfer.Status.IN_TRANSIT:
                return Response({"detail": "Ce transfert a déjà été réceptionné."}, status=status.HTTP_409_CONFLICT)
            if request.user.role != User.Role.OWNER and not request.user.has_perm("stockmanager.central_transfer_receive"):
                raise PermissionDenied("Permission requise : réception d’un transfert du dépôt.")
            warehouse = get_central_warehouse(lock=True)
            items = list(transfer.items.select_for_update().select_related("product").order_by("product_id"))
            stock_rows = {
                row.product_id: row
                for row in CentralWarehouseStock.objects.select_for_update().filter(
                    warehouse=warehouse, product_id__in=[item.product_id for item in items],
                ).order_by("product_id")
            }
            received_at = timezone.now()
            for item in items:
                stock = stock_rows.get(item.product_id)
                if stock is None:
                    stock = CentralWarehouseStock.objects.create(
                        warehouse=warehouse,
                        product=item.product,
                        on_hand_quantity=0,
                        average_cost=item.unit_cost_snapshot,
                        is_active=True,
                    )
                    stock_rows[item.product_id] = stock
                previous = stock.on_hand_quantity
                stock.on_hand_quantity += item.quantity_sent
                stock.is_active = True
                if stock.average_cost == 0:
                    stock.average_cost = item.unit_cost_snapshot
                elif stock.on_hand_quantity:
                    stock.average_cost = (
                        (previous * stock.average_cost + item.quantity_sent * item.unit_cost_snapshot)
                        / stock.on_hand_quantity
                    ).quantize(Decimal("0.01"))
                stock.save(update_fields=["on_hand_quantity", "average_cost", "is_active", "updated_at"])
                item.quantity_received = item.quantity_sent
                item.save(update_fields=["quantity_received"])
                CentralWarehouseMovement.objects.create(
                    warehouse=warehouse,
                    product=item.product,
                    movement_type=CentralWarehouseMovement.MovementType.TRANSFER_IN,
                    quantity_delta=item.quantity_sent,
                    unit_cost=item.unit_cost_snapshot,
                    reason=f"Réception du transfert {transfer.transfer_number}.",
                    occurred_at=received_at,
                    created_by=request.user,
                )
            transfer.status = CentralInboundTransfer.Status.RECEIVED
            transfer.received_at = received_at
            transfer.received_by = request.user
            transfer.save(update_fields=["status", "received_at", "received_by", "updated_at"])
            ActivityLog.objects.create(
                store=transfer.source_store,
                actor_user=request.user,
                action="central_inbound_transfer_received",
                entity_type="central_inbound_transfer",
                entity_id=str(transfer.pk),
                summary=f"Transfert {transfer.transfer_number} réceptionné au dépôt central.",
            )
        return Response(self.get_serializer(transfer).data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_stock_movement(request):
    data = request.data.copy()
    data.setdefault("occurred_at", timezone.now())
    delta = data.get("quantity_delta")
    movement_type = data.get("movement_type")
    store_id = data.get("store")
    product_id = data.get("product")
    allowed_types = (
        StockMovement.MovementType.RECEIPT,
        StockMovement.MovementType.RETURN,
        StockMovement.MovementType.ADJUSTMENT,
        StockMovement.MovementType.DAMAGE,
        StockMovement.MovementType.EXPIRY,
    )
    if movement_type not in allowed_types:
        return Response({"movement_type": "Type de mouvement invalide."}, status=status.HTTP_400_BAD_REQUEST)
    if request.user.role != User.Role.OWNER and not request.user.has_perm("stockmanager.stock_manage"):
        specific_permissions = {
            StockMovement.MovementType.RECEIPT: ("stock_entry",),
            StockMovement.MovementType.RETURN: ("stock_entry",),
            StockMovement.MovementType.DAMAGE: ("stock_exit",),
            StockMovement.MovementType.EXPIRY: ("stock_exit",),
            StockMovement.MovementType.ADJUSTMENT: ("stock_adjust",),
        }[movement_type]
        if not any(request.user.has_perm(f"stockmanager.{code}") for code in specific_permissions):
            return Response({"detail": "Permission requise : enregistrement de ce mouvement de stock."}, status=status.HTTP_403_FORBIDDEN)
    try:
        delta = Decimal(str(delta))
    except (InvalidOperation, TypeError, ValueError):
        return Response({"quantity_delta": "La quantité doit être numérique."}, status=status.HTTP_400_BAD_REQUEST)
    if not delta.is_finite() or delta == 0:
        return Response({"quantity_delta": "La quantité ne peut pas être nulle."}, status=status.HTTP_400_BAD_REQUEST)
    if movement_type in (StockMovement.MovementType.RECEIPT, StockMovement.MovementType.RETURN) and delta < 0:
        return Response({"quantity_delta": "Une réception ou un retour doit augmenter le stock."}, status=status.HTTP_400_BAD_REQUEST)
    if movement_type in (StockMovement.MovementType.DAMAGE, StockMovement.MovementType.EXPIRY) and delta > 0:
        return Response({"quantity_delta": "Une casse ou une péremption doit diminuer le stock."}, status=status.HTTP_400_BAD_REQUEST)
    store = get_object_or_404(Store, pk=store_id, status="active")
    if request.user.role != User.Role.OWNER and not request.user.store_assignments.filter(store=store).exists():
        return Response({"detail": "Vous n’avez pas accès à ce magasin."}, status=status.HTTP_403_FORBIDDEN)
    product = get_object_or_404(Product, pk=product_id, status="active")
    serializer = StockMovementSerializer(data=data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    with transaction.atomic():
        stock, _ = StoreProduct.objects.select_for_update().get_or_create(
            store=store,
            product=product,
            defaults={"on_hand_quantity": 0},
        )
        following_quantity = stock.on_hand_quantity + delta
        if following_quantity < 0:
            return Response({"quantity_delta": "Stock insuffisant."}, status=status.HTTP_400_BAD_REQUEST)
        stock.on_hand_quantity = following_quantity
        stock.save(update_fields=["on_hand_quantity", "updated_at"])
        serializer.save(created_by=request.user)
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def open_cash_session(request):
    if request.user.role != User.Role.OWNER and not (
        request.user.has_perm("stockmanager.cash_open")
        or request.user.has_perm("stockmanager.cash_manage")
    ):
        return Response({"detail": "Permission requise : gestion de caisse."}, status=status.HTTP_403_FORBIDDEN)
    store_id = request.data.get("store")
    try:
        opening_amount = Decimal(str(request.data.get("opening_amount")))
    except (InvalidOperation, TypeError, ValueError):
        return Response({"opening_amount": "Le fond de caisse doit être un montant valide."}, status=status.HTTP_400_BAD_REQUEST)
    if not opening_amount.is_finite() or opening_amount < 0:
        return Response({"opening_amount": "Le fond de caisse doit être positif ou nul."}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        try:
            store = Store.objects.select_for_update().get(pk=store_id, status="active")
        except (Store.DoesNotExist, ValueError, TypeError):
            return Response({"store": "Magasin actif introuvable."}, status=status.HTTP_400_BAD_REQUEST)
        if request.user.role != User.Role.OWNER and not request.user.store_assignments.filter(store=store).exists():
            return Response({"detail": "Vous n’avez pas accès à ce magasin."}, status=status.HTTP_403_FORBIDDEN)
        existing_session = CashSession.objects.filter(store=store, status=CashSession.Status.OPEN).first()
        if existing_session:
            if timezone.localdate(existing_session.opened_at) != timezone.localdate():
                return Response(
                    {"detail": "Clôturez la session de la veille avant d’en ouvrir une nouvelle."},
                    status=status.HTTP_409_CONFLICT,
                )
            return Response({"detail": "Une session de caisse est déjà ouverte pour ce magasin."}, status=status.HTTP_409_CONFLICT)
        opening_note = str(request.data.get("opening_note", "")).strip()
        if len(opening_note) > 500:
            return Response({"opening_note": "Le commentaire ne peut pas dépasser 500 caractères."}, status=status.HTTP_400_BAD_REQUEST)
        session = CashSession.objects.create(
            store=store,
            opened_by=request.user,
            opened_at=timezone.now(),
            opening_amount=opening_amount,
            opening_note=opening_note,
        )
    return Response(CashSessionSerializer(session).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def close_cash_session(request, pk):
    try:
        counted_amount = Decimal(str(request.data.get("counted_amount")))
    except (InvalidOperation, TypeError, ValueError):
        return Response({"counted_amount": "Le montant compté doit être un montant valide."}, status=status.HTTP_400_BAD_REQUEST)
    if not counted_amount.is_finite() or counted_amount < 0:
        return Response({"counted_amount": "Le montant compté doit être positif ou nul."}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        session = CashSession.objects.select_for_update().filter(
            pk=pk,
            status=CashSession.Status.OPEN,
        ).first()
        if session is None:
            return Response({"detail": "Session de caisse ouverte introuvable."}, status=status.HTTP_404_NOT_FOUND)
        if request.user.role != User.Role.OWNER and not (
            request.user.has_perm("stockmanager.cash_manage")
            or request.user.has_perm("stockmanager.cash_force_close")
        ):
            required_permission = (
                "cash_close_own" if session.opened_by_id == request.user.pk else "cash_close_other"
            )
            if (
                not request.user.has_perm("stockmanager.cash_force_close")
                and not request.user.has_perm(f"stockmanager.{required_permission}")
            ):
                return Response({"detail": "Permission requise : clôture de cette caisse."}, status=status.HTTP_403_FORBIDDEN)
        if request.user.role != User.Role.OWNER and not request.user.store_assignments.filter(store=session.store).exists():
            return Response({"detail": "Vous n’avez pas accès à ce magasin."}, status=status.HTTP_403_FORBIDDEN)

        cash_payments = Payment.objects.filter(
            cash_session=session,
            method=Payment.Method.CASH,
            status=Payment.Status.CONFIRMED,
        )
        incoming_payments = cash_payments.filter(direction=Payment.Direction.IN).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        outgoing_payments = cash_payments.filter(direction=Payment.Direction.OUT).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        cash_movements = CashMovement.objects.filter(cash_session=session)
        incoming_movements = cash_movements.filter(movement_type=CashMovement.MovementType.IN).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        outgoing_movements = cash_movements.filter(
            movement_type__in=(
                CashMovement.MovementType.OUT,
                CashMovement.MovementType.EXPENSE,
                CashMovement.MovementType.WITHDRAWAL,
            ),
        ).aggregate(total=Sum("amount"))["total"] or Decimal("0")

        session.status = CashSession.Status.CLOSED
        session.closed_by = request.user
        session.closed_at = timezone.now()
        session.counted_amount = counted_amount
        session.expected_amount = (
            session.opening_amount
            + incoming_payments
            - outgoing_payments
            + incoming_movements
            - outgoing_movements
        )
        session.variance_amount = counted_amount - session.expected_amount
        session.closing_note = request.data.get("closing_note", "")
        session.save()
    return Response(CashSessionSerializer(session).data)
