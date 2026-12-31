import re

from django.contrib.auth import authenticate
from django.contrib.auth.models import Permission
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from .access_control import DEFAULT_ROLE_PERMISSIONS, expand_legacy_permissions
from .models import (
    ActivityLog,
    AlertNotification,
    BusinessSettings,
    CentralInboundTransfer,
    CentralInboundTransferItem,
    CentralStockTransfer,
    CentralStockTransferItem,
    CentralWarehouseMovement,
    CentralWarehouseReceipt,
    CentralWarehouseStock,
    CashMovement,
    CashSession,
    Customer,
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


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        user = authenticate(
            request=self.context.get("request"),
            username=attrs["email"],
            password=attrs["password"],
        )
        if user is None or not user.is_active:
            raise serializers.ValidationError("Adresse e-mail ou mot de passe invalide.")
        attrs["user"] = user
        return attrs


class UserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, min_length=8)
    store_ids = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False)
    permissions = serializers.ListField(child=serializers.CharField(), required=False, write_only=True)

    class Meta:
        model = User
        fields = ("id", "email", "full_name", "phone", "role", "status", "discount_limit_percent", "password", "store_ids", "permissions")
        read_only_fields = ("id",)

    def validate_store_ids(self, values):
        ids = list(dict.fromkeys(values))
        if Store.objects.filter(pk__in=ids).count() != len(ids):
            raise serializers.ValidationError("Un ou plusieurs magasins sont introuvables.")
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if user and user.role != User.Role.OWNER:
            assigned = set(user.store_assignments.values_list("store_id", flat=True))
            if not set(ids).issubset(assigned):
                raise serializers.ValidationError("Vous ne pouvez attribuer que les magasins auxquels vous avez accès.")
        return ids

    def validate(self, attrs):
        attrs = super().validate(attrs)
        request_user = getattr(self.context.get("request"), "user", None)
        if self.instance and attrs.get("status", self.instance.status) != self.instance.status:
            if self.instance.pk == getattr(request_user, "pk", None):
                raise PermissionDenied("Vous ne pouvez pas désactiver ou réactiver votre propre compte.")
            if self.instance.role == User.Role.OWNER and attrs.get("status") != User.Status.ACTIVE:
                raise PermissionDenied("Le compte propriétaire ne peut pas être désactivé.")
        if request_user and request_user.role != User.Role.OWNER:
            role_requested = "role" in attrs
            permissions_requested = "permissions" in attrs
            if self.instance and self.instance.pk == request_user.pk and (role_requested or permissions_requested):
                raise PermissionDenied("Vous ne pouvez pas modifier vos propres droits.")
            if role_requested and not (
                request_user.has_perm("stockmanager.users_assign_roles")
                or request_user.has_perm("stockmanager.users_manage_permissions")
            ):
                raise PermissionDenied("Permission requise : attribution des rôles.")
            if permissions_requested and not request_user.has_perm("stockmanager.users_manage_permissions"):
                raise PermissionDenied("Permission requise : gestion des rôles et permissions.")
            if self.instance and self.instance.role == User.Role.OWNER:
                raise PermissionDenied("Le compte propriétaire ne peut être modifié que par le propriétaire.")
        if not self.instance and attrs.get("role", User.Role.CASHIER) != User.Role.OWNER and not attrs.get("store_ids"):
            raise serializers.ValidationError({"store_ids": "Attribuez au moins un magasin à cet utilisateur."})
        if self.instance and self.instance.role != User.Role.OWNER and attrs.get("store_ids") == []:
            raise serializers.ValidationError({"store_ids": "Un utilisateur doit conserver au moins un magasin attribué."})
        return attrs

    def validate_permissions(self, values):
        codenames = list(dict.fromkeys(values))
        permissions = list(Permission.objects.filter(
            content_type__app_label="stockmanager",
            codename__in=codenames,
        ))
        found = {permission.codename for permission in permissions}
        missing = sorted(set(codenames) - found)
        if missing:
            raise serializers.ValidationError(f"Permissions inconnues : {', '.join(missing)}")
        return permissions

    def _save_assignments(self, user, store_ids=None, permissions=None):
        if store_ids is not None:
            request_user = getattr(self.context.get("request"), "user", None)
            if request_user and request_user.role != User.Role.OWNER:
                assigned = set(request_user.store_assignments.values_list("store_id", flat=True))
                store_ids = list(set(user.store_assignments.values_list("store_id", flat=True)) - assigned) + list(store_ids)
            UserStore.objects.filter(user=user).delete()
            for index, store_id in enumerate(dict.fromkeys(store_ids)):
                UserStore.objects.create(user=user, store_id=store_id, is_default=index == 0)
        if permissions is not None:
            user.user_permissions.set(permissions)

    def _default_permissions(self, role):
        codes = DEFAULT_ROLE_PERMISSIONS.get(role, set())
        permissions = list(Permission.objects.filter(
            content_type__app_label="stockmanager",
            codename__in=codes,
        ))
        found = {permission.codename for permission in permissions}
        missing = sorted(codes - found)
        if missing:
            raise serializers.ValidationError({
                "permissions": f"Les permissions par défaut sont absentes de la base : {', '.join(missing)}. Exécutez les migrations."
            })
        return permissions

    def create(self, validated_data):
        password = validated_data.pop("password", None)
        store_ids = validated_data.pop("store_ids", [])
        permissions = validated_data.pop("permissions", None)
        if not password:
            raise serializers.ValidationError({"password": "Un mot de passe est requis."})
        if permissions is None:
            permissions = self._default_permissions(validated_data.get("role", User.Role.CASHIER))
        with transaction.atomic():
            user = User.objects.create_user(password=password, **validated_data)
            self._save_assignments(user, store_ids, permissions)
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        store_ids = validated_data.pop("store_ids", None)
        permissions = validated_data.pop("permissions", None)
        next_role = validated_data.get("role", instance.role)
        if permissions is None and next_role != instance.role:
            permissions = self._default_permissions(next_role)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        with transaction.atomic():
            instance.save()
            self._save_assignments(instance, store_ids, permissions)
        return instance

    def to_representation(self, instance):
        output = super().to_representation(instance)
        store_ids = instance.store_assignments.values_list("store_id", flat=True)
        request_user = getattr(self.context.get("request"), "user", None)
        if request_user and request_user.role != User.Role.OWNER:
            assigned = request_user.store_assignments.values_list("store_id", flat=True)
            store_ids = store_ids.filter(store_id__in=assigned)
        output["store_ids"] = list(store_ids)
        assigned_permissions = instance.user_permissions.filter(
            content_type__app_label="stockmanager",
        ).values_list("codename", flat=True)
        output["permissions"] = sorted(expand_legacy_permissions(assigned_permissions))
        return output

class StoreSerializer(serializers.ModelSerializer):
    class Meta:
        model = Store
        fields = (
            "id", "code", "name", "manager_name", "phone", "location", "address",
            "invoice_prefix", "invoice_format", "status",
        )
        read_only_fields = ("id",)
        extra_kwargs = {
            "code": {"required": False},
            "invoice_prefix": {"required": False},
        }

    def create(self, validated_data):
        validated_data.setdefault("code", f"MAG-{timezone.now():%y%m%d%H%M%S}")
        validated_data.setdefault("invoice_prefix", validated_data["code"][-8:])
        return super().create(validated_data)


class StoreProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = StoreProduct
        fields = ("id", "store", "product", "on_hand_quantity", "reorder_level", "average_cost", "is_active")
        read_only_fields = ("id",)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = getattr(self.context.get("request"), "user", None)
        if not user or (user.role != User.Role.OWNER and not user.has_perm("stockmanager.view_purchase_costs")):
            data.pop("average_cost", None)
        return data


class ProductSerializer(serializers.ModelSerializer):
    code = serializers.CharField(required=False, allow_blank=True)
    auto_generate_code = serializers.BooleanField(write_only=True, required=False, default=False)
    category_name = serializers.CharField(source="category.name", read_only=True)
    category_label = serializers.CharField(write_only=True, required=False, allow_blank=True)
    store = serializers.PrimaryKeyRelatedField(
        queryset=Store.objects.all(), write_only=True, required=False,
    )
    initial_stock = serializers.DecimalField(
        max_digits=18, decimal_places=3, write_only=True, required=False, default=0,
    )
    reorder_level = serializers.DecimalField(
        max_digits=18, decimal_places=3, write_only=True, required=False, default=12,
    )
    average_cost = serializers.DecimalField(
        max_digits=18, decimal_places=2, write_only=True, required=False, default=0,
    )

    class Meta:
        model = Product
        fields = (
            "id", "category", "category_name", "category_label", "code", "barcode", "name", "description", "image",
            "unit", "retail_price", "wholesale_price", "status", "store",
            "initial_stock", "reorder_level", "average_cost", "auto_generate_code",
        )
        read_only_fields = ("id",)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        name = attrs.get("name")
        if name and Product.objects.filter(name__iexact=name.strip()).exclude(
            pk=self.instance.pk if self.instance else None,
        ).exists():
            raise serializers.ValidationError({"name": "Un produit portant ce nom existe déjà dans le catalogue."})
        user = getattr(self.context.get("request"), "user", None)
        store = attrs.get("store")
        if user and user.role != User.Role.OWNER:
            if store and not user.store_assignments.filter(store=store).exists():
                raise serializers.ValidationError({"store": "Vous n’avez pas accès à ce magasin."})
            if attrs.get("initial_stock", 0) > 0 and not (
                user.has_perm("stockmanager.stock_entry") or user.has_perm("stockmanager.stock_manage")
            ):
                raise serializers.ValidationError({"initial_stock": "Permission requise : gestion du stock."})
            if not self.instance and attrs.get("average_cost", 0) > 0 and not (
                user.has_perm("stockmanager.products_price_purchase") or user.has_perm("stockmanager.products_manage")
            ):
                raise serializers.ValidationError({"average_cost": "Permission requise : définition du prix d’achat."})
            if self.instance:
                ignored_fields = {"store", "initial_stock", "reorder_level", "average_cost", "auto_generate_code"}
                price_fields = {
                    field for field in ("retail_price", "wholesale_price")
                    if field in attrs and attrs[field] != getattr(self.instance, field)
                }
                other_fields = set()
                for field, value in attrs.items():
                    if field in ignored_fields | price_fields:
                        continue
                    if field == "category_label":
                        existing_category = self.instance.category.name if self.instance.category else ""
                        if value.strip() != existing_category:
                            other_fields.add(field)
                    elif value != getattr(self.instance, field, None):
                        other_fields.add(field)
                if price_fields and not (
                    user.has_perm("stockmanager.products_price_sale") or user.has_perm("stockmanager.products_manage")
                ):
                    raise serializers.ValidationError({"retail_price": "Permission requise : modification des prix de vente."})
                if other_fields and not (
                    user.has_perm("stockmanager.products_update") or user.has_perm("stockmanager.products_manage")
                ):
                    raise serializers.ValidationError({"detail": "Permission requise : modification des produits."})
        return attrs

    def create(self, validated_data):
        category_name = validated_data.pop("category_label", "").strip()
        store = validated_data.pop("store", None)
        auto_generate_code = validated_data.pop("auto_generate_code", False)
        initial_stock = validated_data.pop("initial_stock", 0)
        reorder_level = validated_data.pop("reorder_level", 12)
        average_cost = validated_data.pop("average_cost", 0)
        with transaction.atomic():
            if category_name:
                category, _ = ProductCategory.objects.get_or_create(name=category_name)
                validated_data["category"] = category
            else:
                category = validated_data.get("category")
            if auto_generate_code:
                categories = list(ProductCategory.objects.select_for_update().order_by("id"))
                validated_data["code"] = self._next_category_code(category, categories)
            product = super().create(validated_data)
            if store:
                StoreProduct.objects.create(
                    store=store,
                    product=product,
                    on_hand_quantity=0,
                    reorder_level=reorder_level,
                    average_cost=average_cost,
                )
                if initial_stock:
                    StockMovement.objects.create(
                        store=store,
                        product=product,
                        movement_type=StockMovement.MovementType.RECEIPT,
                        quantity_delta=initial_stock,
                        unit_cost=average_cost,
                        reason="Stock initial",
                        occurred_at=timezone.now(),
                        created_by=self.context["request"].user,
                    )
                    StoreProduct.objects.filter(store=store, product=product).update(
                        on_hand_quantity=initial_stock,
                    )
        return product

    @staticmethod
    def _next_category_code(category, categories):
        category_name = category.name if category else "Catalogue"
        base = re.sub(r"[^A-Z0-9]", "", slugify(category_name).upper()) or "CAT"
        prefix = base[:3]
        same_initials = [
            re.sub(r"[^A-Z0-9]", "", slugify(item.name).upper()) or "CAT"
            for item in categories
            if category and item.pk != category.pk
        ]
        if any(name[:3] == prefix for name in same_initials):
            prefix = base[:4]

        motif = re.compile(rf"^{re.escape(prefix)}--(\d+)$")
        numeros = (
            int(match.group(1))
            for code in Product.objects.filter(code__startswith=f"{prefix}--").values_list("code", flat=True)
            if (match := motif.fullmatch(code))
        )
        suivant = max(numeros, default=0) + 1
        return f"{prefix}--{suivant:04d}"

    def update(self, instance, validated_data):
        category_name = validated_data.pop("category_label", None)
        validated_data.pop("store", None)
        validated_data.pop("initial_stock", None)
        validated_data.pop("reorder_level", None)
        validated_data.pop("average_cost", None)
        if category_name is not None:
            if category_name.strip():
                validated_data["category"], _ = ProductCategory.objects.get_or_create(name=category_name.strip())
            else:
                validated_data["category"] = None
        return super().update(instance, validated_data)


class SimpleModelSerializer(serializers.ModelSerializer):
    class Meta:
        fields = "__all__"
        read_only_fields = ("id", "created_at", "updated_at")


class ProductCategorySerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = ProductCategory


class CustomerSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = Customer


class SupplierSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = Supplier


class CashSessionSerializer(SimpleModelSerializer):
    store_name = serializers.CharField(source="store.name", read_only=True)
    opened_by_name = serializers.CharField(source="opened_by.full_name", read_only=True)
    closed_by_name = serializers.CharField(source="closed_by.full_name", read_only=True, allow_null=True)
    is_current_day = serializers.SerializerMethodField()

    def get_is_current_day(self, instance):
        return timezone.localdate(instance.opened_at) == timezone.localdate()

    class Meta(SimpleModelSerializer.Meta):
        model = CashSession
        fields = (
            "id", "store", "store_name", "opened_by", "opened_by_name", "closed_by", "closed_by_name",
            "status", "opened_at", "closed_at", "opening_amount", "opening_note", "expected_amount",
            "counted_amount", "variance_amount", "closing_note", "open_flag", "is_current_day", "created_at", "updated_at",
        )
        read_only_fields = fields


class SaleLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleItem
        fields = ("id", "product", "product_code_snapshot", "product_name_snapshot", "unit_snapshot", "quantity", "unit_price", "unit_cost_snapshot", "line_total")

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = getattr(self.context.get("request"), "user", None)
        if not user or (user.role != User.Role.OWNER and not user.has_perm("stockmanager.view_purchase_costs")):
            data.pop("unit_cost_snapshot", None)
        return data


class SaleSerializer(SimpleModelSerializer):
    items = SaleLineSerializer(many=True, read_only=True)
    cashier_name = serializers.CharField(source="cashier.full_name", read_only=True)

    class Meta(SimpleModelSerializer.Meta):
        model = Sale


class SaleItemSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = SaleItem

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = getattr(self.context.get("request"), "user", None)
        if not user or (user.role != User.Role.OWNER and not user.has_perm("stockmanager.view_purchase_costs")):
            data.pop("unit_cost_snapshot", None)
        return data


class PurchaseSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = Purchase


class PurchaseItemSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = PurchaseItem

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = getattr(self.context.get("request"), "user", None)
        if not user or (user.role != User.Role.OWNER and not user.has_perm("stockmanager.view_purchase_costs")):
            data.pop("unit_cost", None)
            data.pop("line_total", None)
        return data


class StockMovementSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = StockMovement
        read_only_fields = ("id", "created_at", "created_by")
        fields = "__all__"
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_code = serializers.CharField(source="product.code", read_only=True)
    store_name = serializers.CharField(source="store.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)

    def update(self, instance, validated_data):
        raise serializers.ValidationError("Le registre des mouvements de stock est immuable.")


class StockTransferItemSerializer(serializers.ModelSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = StockTransferItem
        fields = (
            "id",
            "product",
            "product_code",
            "product_name",
            "quantity_sent",
            "quantity_received",
            "unit_cost_snapshot",
        )
        read_only_fields = fields


class StockTransferSerializer(serializers.ModelSerializer):
    source_store_name = serializers.CharField(source="source_store.name", read_only=True)
    destination_store_name = serializers.CharField(source="destination_store.name", read_only=True)
    items = StockTransferItemSerializer(many=True, read_only=True)

    class Meta:
        model = StockTransfer
        fields = (
            "id",
            "source_store",
            "source_store_name",
            "destination_store",
            "destination_store_name",
            "transfer_number",
            "status",
            "reason",
            "shipped_at",
            "received_at",
            "created_by",
            "received_by",
            "items",
        )
        read_only_fields = fields


class CentralWarehouseStockSerializer(serializers.ModelSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    retail_price = serializers.DecimalField(source="product.retail_price", max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = CentralWarehouseStock
        fields = ("id", "product", "product_code", "product_name", "unit", "retail_price", "on_hand_quantity", "average_cost", "is_active", "updated_at")
        read_only_fields = fields

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = getattr(self.context.get("request"), "user", None)
        if not user or (user.role != User.Role.OWNER and not user.has_perm("stockmanager.view_purchase_costs")):
            data.pop("average_cost", None)
        return data


class CentralWarehouseMovementSerializer(serializers.ModelSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    actor_name = serializers.CharField(source="created_by.full_name", read_only=True)
    receipt_number = serializers.CharField(source="receipt_item.receipt.receipt_number", read_only=True, allow_null=True)
    transfer_number = serializers.CharField(source="transfer_item.transfer.transfer_number", read_only=True, allow_null=True)

    class Meta:
        model = CentralWarehouseMovement
        fields = (
            "id", "product", "product_code", "product_name", "unit", "movement_type", "quantity_delta",
            "unit_cost", "reason", "occurred_at", "created_by", "actor_name", "receipt_number", "transfer_number",
        )
        read_only_fields = fields

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = getattr(self.context.get("request"), "user", None)
        if not user or (user.role != User.Role.OWNER and not user.has_perm("stockmanager.view_purchase_costs")):
            data.pop("unit_cost", None)
        return data


class CentralStockTransferItemSerializer(serializers.ModelSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)

    class Meta:
        model = CentralStockTransferItem
        fields = ("id", "product", "product_code", "product_name", "unit", "quantity_sent", "quantity_received", "unit_cost_snapshot")
        read_only_fields = fields

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or (user.role != User.Role.OWNER and not user.has_perm("stockmanager.view_purchase_costs")):
            data.pop("unit_cost_snapshot", None)
        return data


class CentralStockTransferSerializer(serializers.ModelSerializer):
    destination_store_name = serializers.CharField(source="destination_store.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)
    received_by_name = serializers.CharField(source="received_by.full_name", read_only=True, allow_null=True)
    items = CentralStockTransferItemSerializer(many=True, read_only=True)

    class Meta:
        model = CentralStockTransfer
        fields = (
            "id", "transfer_number", "status", "destination_store", "destination_store_name", "reason",
            "shipped_at", "received_at", "created_by", "created_by_name", "received_by", "received_by_name", "items",
        )
        read_only_fields = fields


class CentralInboundTransferItemSerializer(serializers.ModelSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)

    class Meta:
        model = CentralInboundTransferItem
        fields = ("id", "product", "product_code", "product_name", "unit", "quantity_sent", "quantity_received", "unit_cost_snapshot")
        read_only_fields = fields


class CentralInboundTransferSerializer(serializers.ModelSerializer):
    source_store_name = serializers.CharField(source="source_store.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)
    received_by_name = serializers.CharField(source="received_by.full_name", read_only=True, allow_null=True)
    items = CentralInboundTransferItemSerializer(many=True, read_only=True)

    class Meta:
        model = CentralInboundTransfer
        fields = (
            "id", "transfer_number", "status", "source_store", "source_store_name", "reason",
            "shipped_at", "received_at", "created_by", "created_by_name", "received_by", "received_by_name", "items",
        )
        read_only_fields = fields


class CentralWarehouseReceiptSerializer(serializers.ModelSerializer):
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)

    class Meta:
        model = CentralWarehouseReceipt
        fields = (
            "id", "receipt_number", "supplier", "supplier_name", "supplier_invoice_number", "received_at",
            "subtotal", "shipping_cost", "total_amount", "notes", "created_by", "created_by_name",
        )
        read_only_fields = fields


class InventoryCountLineSerializer(serializers.ModelSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = InventoryCountLine
        fields = (
            "id",
            "product",
            "product_code",
            "product_name",
            "expected_quantity",
            "counted_quantity",
            "difference_quantity",
            "reason",
        )
        read_only_fields = fields


class InventoryCountSerializer(serializers.ModelSerializer):
    store_name = serializers.CharField(source="store.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)
    validated_by_name = serializers.CharField(source="validated_by.full_name", read_only=True, allow_null=True)
    lines = InventoryCountLineSerializer(many=True, read_only=True)

    class Meta:
        model = InventoryCount
        fields = (
            "id",
            "store",
            "store_name",
            "count_number",
            "status",
            "started_at",
            "completed_at",
            "created_by",
            "created_by_name",
            "validated_by",
            "validated_by_name",
            "validated_at",
            "notes",
            "lines",
        )
        read_only_fields = fields


class ExpenseCategorySerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = ExpenseCategory


class ExpenseSerializer(SimpleModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    payment_method = serializers.SerializerMethodField()

    def get_payment_method(self, instance):
        payment = instance.payments.order_by("-id").first()
        return payment.method if payment else None

    class Meta(SimpleModelSerializer.Meta):
        model = Expense


class PaymentSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = Payment


class CashMovementSerializer(SimpleModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)

    class Meta(SimpleModelSerializer.Meta):
        model = CashMovement
        fields = (
            "id", "cash_session", "movement_type", "amount", "reason",
            "created_by", "created_by_name", "occurred_at", "created_at",
        )
        read_only_fields = ("id", "created_by", "created_by_name", "created_at")


class ActivityLogSerializer(SimpleModelSerializer):
    actor_name = serializers.CharField(source="created_by.full_name", read_only=True)

    class Meta(SimpleModelSerializer.Meta):
        model = ActivityLog

    def update(self, instance, validated_data):
        raise serializers.ValidationError("Le journal d'activité est immuable.")


class AlertNotificationSerializer(serializers.ModelSerializer):
    store_name = serializers.CharField(source="store.name", read_only=True)
    status = serializers.SerializerMethodField()

    class Meta:
        model = AlertNotification
        fields = (
            "id", "store", "store_name", "alert_key", "alert_type", "title", "detail",
            "is_read", "is_active", "status", "created_at", "updated_at", "resolved_at",
        )
        read_only_fields = (
            "id", "store", "store_name", "alert_key", "alert_type", "title", "detail",
            "is_active", "status", "created_at", "updated_at", "resolved_at",
        )

    def get_status(self, instance):
        if not instance.is_active:
            return "resolved"
        return "read" if instance.is_read else "unread"


class BusinessSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = BusinessSettings
        fields = "__all__"
        read_only_fields = ("id", "updated_at")

    def validate(self, attrs):
        attrs = super().validate(attrs)
        user = getattr(self.context.get("request"), "user", None)
        if not user or user.role == User.Role.OWNER:
            return attrs

        changed_fields = {
            field for field, value in attrs.items()
            if self.instance is None or value != getattr(self.instance, field)
        }
        cash_fields = {"discount_approval_limit"}
        required_permissions = set()
        if changed_fields & cash_fields:
            required_permissions.add("settings_cash_update")
        if changed_fields - cash_fields:
            required_permissions.add("settings_business_update")
        if not all(
            user.has_perm(f"stockmanager.{permission}") or user.has_perm("stockmanager.stores_manage")
            for permission in required_permissions
        ):
            raise serializers.ValidationError(
                {"detail": "Permission requise pour modifier ces paramètres."}
            )
        return attrs


class UserStoreSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserStore
        fields = ("user", "store", "is_default", "created_at")
        read_only_fields = ("created_at",)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        request_user = getattr(self.context.get("request"), "user", None)
        if request_user and request_user.role != User.Role.OWNER:
            store = attrs.get("store", getattr(self.instance, "store", None))
            if not store or not request_user.store_assignments.filter(store=store).exists():
                raise serializers.ValidationError({"store": "Vous ne pouvez gérer que les attributions de vos magasins."})
            target_user = attrs.get("user", getattr(self.instance, "user", None))
            if target_user and target_user.store_assignments.exists() and not target_user.store_assignments.filter(
                store_id__in=request_user.store_assignments.values_list("store_id", flat=True),
            ).exists():
                raise serializers.ValidationError({"user": "Cet utilisateur n’appartient pas à vos magasins."})
        return attrs
