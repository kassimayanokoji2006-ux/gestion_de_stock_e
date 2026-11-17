from django.contrib.auth import login, logout
from django.db import transaction
from django.db.models import Sum
from decimal import Decimal, InvalidOperation
from django.utils import timezone
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .api_serializers import (
    ActivityLogSerializer,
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


def can_manage_stock(user, *stores):
    if user.role not in (User.Role.OWNER, User.Role.MANAGER, User.Role.STOREKEEPER):
        return False
    assigned_store_ids = set(user.store_assignments.values_list("store_id", flat=True))
    return not assigned_store_ids or all(store.pk in assigned_store_ids for store in stores)


@api_view(["POST"])
@permission_classes([AllowAny])
def token_login(request):
    serializer = LoginSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    user = serializer.validated_data["user"]
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": UserSerializer(user).data})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def token_logout(request):
    Token.objects.filter(user=request.user).delete()
    logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def current_user(request):
    return Response(UserSerializer(request.user).data)


class ScopedModelViewSet(viewsets.ModelViewSet):
    def get_queryset(self):
        queryset = super().get_queryset()
        store_id = self.request.query_params.get("store")
        if store_id and any(field.name == "store" for field in queryset.model._meta.fields):
            queryset = queryset.filter(store_id=store_id)
        return queryset


class UserViewSet(ScopedModelViewSet):
    queryset = User.objects.all().order_by("full_name")
    serializer_class = UserSerializer


class StoreViewSet(ScopedModelViewSet):
    queryset = Store.objects.all().order_by("name")
    serializer_class = StoreSerializer


class StoreProductViewSet(ScopedModelViewSet):
    queryset = StoreProduct.objects.select_related("store", "product").all()
    serializer_class = StoreProductSerializer
    http_method_names = ["get", "head", "options"]


class ProductViewSet(ScopedModelViewSet):
    queryset = Product.objects.select_related("category").all().order_by("name")
    serializer_class = ProductSerializer

    def create(self, request, *args, **kwargs):
        data = request.data.copy()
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
        data = request.data.copy()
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


class CustomerViewSet(ScopedModelViewSet):
    queryset = Customer.objects.all().order_by("name")
    serializer_class = CustomerSerializer


class SupplierViewSet(ScopedModelViewSet):
    queryset = Supplier.objects.all().order_by("name")
    serializer_class = SupplierSerializer


class CashSessionViewSet(ScopedModelViewSet):
    queryset = CashSession.objects.all().order_by("-opened_at")
    serializer_class = CashSessionSerializer
    http_method_names = ["get", "head", "options"]


class SaleViewSet(ScopedModelViewSet):
    queryset = Sale.objects.select_related("store", "customer", "cashier", "cash_session").all().order_by("-sold_at")
    serializer_class = SaleSerializer
    http_method_names = ["get", "post", "patch", "head", "options"]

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
                cash_session = None
                if sale_type == Sale.SaleType.RETAIL or method == Payment.Method.CASH:
                    cash_session = get_object_or_404(
                        CashSession.objects.select_for_update(),
                        store=store,
                        status=CashSession.Status.OPEN,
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
                    line_total = unit_price * quantity
                    subtotal += line_total
                    prepared_items.append((product, store_product, quantity, unit_price, line_total))

                discount = Decimal(str(data.get("discount_amount", "0")))
                if discount < 0 or discount > subtotal:
                    return Response({"discount_amount": "Remise invalide."}, status=status.HTTP_400_BAD_REQUEST)
                total = subtotal - discount
                customer = None
                if data.get("customer"):
                    customer = Customer.objects.select_for_update().filter(
                        pk=data["customer"],
                        status="active",
                    ).first()
                    if customer is None:
                        return Response({"customer": "Client actif introuvable."}, status=status.HTTP_400_BAD_REQUEST)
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
                        return Response(
                            {"customer": "Le plafond de crédit du client serait dépassé."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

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
        except (KeyError, TypeError, ValueError, InvalidOperation, Store.DoesNotExist):
            return Response({"detail": "Les données de la vente sont invalides."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(SaleSerializer(sale).data, status=status.HTTP_201_CREATED)


class SaleItemViewSet(ScopedModelViewSet):
    queryset = SaleItem.objects.select_related("sale", "product").all()
    serializer_class = SaleItemSerializer
    http_method_names = ["get", "head", "options"]


class PurchaseViewSet(ScopedModelViewSet):
    queryset = Purchase.objects.select_related("store", "supplier", "created_by").all().order_by("-ordered_at")
    serializer_class = PurchaseSerializer
    http_method_names = ["get", "post", "head", "options"]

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
                cash_session = None
                if paid_amount and method == Payment.Method.CASH:
                    cash_session = CashSession.objects.select_for_update().filter(
                        store=store,
                        status=CashSession.Status.OPEN,
                    ).first()
                    if cash_session is None:
                        return Response(
                            {"cash_session": "Ouvrez une session de caisse avant un règlement fournisseur en espèces."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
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


class StockMovementViewSet(ScopedModelViewSet):
    queryset = StockMovement.objects.select_related("store", "product", "created_by").all().order_by("-occurred_at")
    serializer_class = StockMovementSerializer
    http_method_names = ["get", "head", "options"]


class StockTransferViewSet(ScopedModelViewSet):
    queryset = StockTransfer.objects.select_related(
        "source_store",
        "destination_store",
        "created_by",
        "received_by",
    ).prefetch_related("items__product").all().order_by("-shipped_at")
    serializer_class = StockTransferSerializer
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

            products = {
                product.pk: product
                for product in Product.objects.filter(pk__in=sorted(quantities), status="active")
            }
            if len(products) != len(quantities):
                return Response({"items": "Un ou plusieurs produits sont introuvables ou inactifs."}, status=status.HTTP_400_BAD_REQUEST)

            stocks = {
                stock.product_id: stock
                for stock in StoreProduct.objects.select_for_update()
                .filter(store_id=source_id, product_id__in=sorted(quantities), is_active=True)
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

            source_store = stores[source_id]
            destination_store = stores[destination_id]
            if not can_manage_stock(request.user, source_store, destination_store):
                return Response({"detail": "Vous n’êtes pas autorisé à gérer le stock de ces magasins."}, status=status.HTTP_403_FORBIDDEN)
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
            if not can_manage_stock(request.user, transfer.destination_store):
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
            if not can_manage_stock(request.user, store):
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


class ExpenseViewSet(ScopedModelViewSet):
    queryset = Expense.objects.select_related("store", "category", "created_by").all().order_by("-occurred_at")
    serializer_class = ExpenseSerializer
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
                if approved:
                    Payment.objects.create(
                        store=store,
                        direction=Payment.Direction.OUT,
                        method=method,
                        amount=amount,
                        reference=data.get("reference") or None,
                        status=Payment.Status.CONFIRMED,
                        paid_at=expense.occurred_at,
                        expense=expense,
                        cash_session=cash_session,
                        recorded_by=request.user,
                        verified_by=request.user,
                        verified_at=timezone.now(),
                    )
        except (KeyError, ValueError, InvalidOperation, Store.DoesNotExist):
            return Response({"detail": "Les données de la dépense sont invalides."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(ExpenseSerializer(expense).data, status=status.HTTP_201_CREATED)


class PaymentViewSet(ScopedModelViewSet):
    queryset = Payment.objects.select_related("store", "sale", "purchase", "expense").all().order_by("-paid_at")
    serializer_class = PaymentSerializer
    http_method_names = ["get", "post", "patch", "head", "options"]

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
        if request.user.role not in (User.Role.OWNER, User.Role.MANAGER, User.Role.ACCOUNTANT):
            return Response({"detail": "Vous n’êtes pas autorisé à vérifier les paiements."}, status=status.HTTP_403_FORBIDDEN)
        try:
            with transaction.atomic():
                payment = Payment.objects.select_for_update().get(pk=kwargs["pk"])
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

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data["amount"] <= 0:
            return Response({"amount": "Le montant du mouvement doit être supérieur à zéro."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            session = CashSession.objects.select_for_update().filter(
                pk=serializer.validated_data["cash_session"].pk,
                status=CashSession.Status.OPEN,
            ).first()
            if session is None:
                return Response({"cash_session": "Une session de caisse ouverte est requise."}, status=status.HTTP_400_BAD_REQUEST)
            self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class ActivityLogViewSet(ScopedModelViewSet):
    queryset = ActivityLog.objects.select_related("store", "actor_user").all().order_by("-created_at")
    serializer_class = ActivityLogSerializer
    http_method_names = ["get", "post", "head", "options"]

    def perform_create(self, serializer):
        serializer.save(actor_user=self.request.user)


class BusinessSettingsViewSet(ScopedModelViewSet):
    queryset = BusinessSettings.objects.all()
    serializer_class = BusinessSettingsSerializer

    def get_object(self):
        obj, _ = BusinessSettings.objects.get_or_create(id=1, defaults={"name": "StockManager"})
        return obj


class UserStoreViewSet(ScopedModelViewSet):
    queryset = UserStore.objects.select_related("user", "store").all()
    serializer_class = UserStoreSerializer
    lookup_field = "user_id"
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_object(self):
        return UserStore.objects.get(user_id=self.kwargs["pk"], store_id=self.request.query_params["store"])


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_stock_movement(request):
    data = request.data.copy()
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
        if CashSession.objects.filter(store=store, status=CashSession.Status.OPEN).exists():
            return Response({"detail": "Une session de caisse est déjà ouverte pour ce magasin."}, status=status.HTTP_409_CONFLICT)
        session = CashSession.objects.create(
            store=store,
            opened_by=request.user,
            opened_at=timezone.now(),
            opening_amount=opening_amount,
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

        cash_payments = Payment.objects.filter(
            cash_session=session,
            method=Payment.Method.CASH,
            status=Payment.Status.CONFIRMED,
        )
        incoming_payments = cash_payments.filter(direction=Payment.Direction.IN).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        outgoing_payments = cash_payments.filter(direction=Payment.Direction.OUT).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        cash_movements = CashMovement.objects.filter(cash_session=session)
        incoming_movements = cash_movements.filter(movement_type=CashMovement.MovementType.IN).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        outgoing_movements = cash_movements.filter(movement_type=CashMovement.MovementType.OUT).aggregate(total=Sum("amount"))["total"] or Decimal("0")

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
