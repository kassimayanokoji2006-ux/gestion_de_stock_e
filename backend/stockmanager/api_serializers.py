import re

from django.contrib.auth import authenticate
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import serializers

from .models import (
    ActivityLog,
    BusinessSettings,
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

    class Meta:
        model = User
        fields = ("id", "email", "full_name", "phone", "role", "status", "discount_limit_percent", "password", "store_ids")
        read_only_fields = ("id",)

    def create(self, validated_data):
        password = validated_data.pop("password", None)
        store_ids = validated_data.pop("store_ids", [])
        if not password:
            raise serializers.ValidationError({"password": "Un mot de passe est requis."})
        user = User.objects.create_user(password=password, **validated_data)
        for index, store_id in enumerate(store_ids):
            UserStore.objects.create(user=user, store_id=store_id, is_default=index == 0)
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        store_ids = validated_data.pop("store_ids", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        if store_ids is not None:
            UserStore.objects.filter(user=instance).delete()
            for index, store_id in enumerate(store_ids):
                UserStore.objects.create(user=instance, store_id=store_id, is_default=index == 0)
        return instance

    def to_representation(self, instance):
        output = super().to_representation(instance)
        output["store_ids"] = list(instance.store_assignments.values_list("store_id", flat=True))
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
    class Meta(SimpleModelSerializer.Meta):
        model = CashSession


class SaleSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = Sale


class SaleItemSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = SaleItem


class PurchaseSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = Purchase


class PurchaseItemSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = PurchaseItem


class StockMovementSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = StockMovement
        read_only_fields = ("id", "created_at", "created_by")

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
            "validated_by",
            "validated_at",
            "notes",
            "lines",
        )
        read_only_fields = fields


class ExpenseCategorySerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = ExpenseCategory


class ExpenseSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = Expense


class PaymentSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = Payment


class CashMovementSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = CashMovement
        read_only_fields = ("id", "created_at", "created_by")


class ActivityLogSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta):
        model = ActivityLog

    def update(self, instance, validated_data):
        raise serializers.ValidationError("Le journal d'activité est immuable.")


class BusinessSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = BusinessSettings
        fields = "__all__"
        read_only_fields = ("id", "updated_at")


class UserStoreSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserStore
        fields = ("user", "store", "is_default", "created_at")
        read_only_fields = ("created_at",)
