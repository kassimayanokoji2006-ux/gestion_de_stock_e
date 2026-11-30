from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.db import models
from django.db.models import Case, Q, Value, When

from .fields import (
    AutoUpdatedTimestampDateTimeField,
    CurrentTimestampDateTimeField,
    UnsignedBigAutoField,
    UnsignedTinyIntegerField,
    VarBinaryField,
)


class BusinessSettings(models.Model):
    id = UnsignedTinyIntegerField(primary_key=True, default=1)
    name = models.CharField(max_length=200)
    nif = models.CharField(max_length=32, null=True, blank=True)
    stat = models.CharField(max_length=32, null=True, blank=True)
    phone = models.CharField(max_length=32, null=True, blank=True)
    email = models.EmailField(max_length=254, null=True, blank=True)
    address = models.CharField(max_length=500, null=True, blank=True)
    currency = models.CharField(max_length=3, default="MGA")
    timezone = models.CharField(max_length=64, default="Indian/Antananarivo")
    vat_enabled = models.BooleanField(default=False)
    vat_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    discount_approval_limit = models.DecimalField(max_digits=5, decimal_places=2, default=5)
    session_timeout_minutes = models.PositiveSmallIntegerField(default=30)
    password_min_length = UnsignedTinyIntegerField(default=8)
    expiry_alert_days = models.PositiveSmallIntegerField(default=30)
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "business_settings"
        permissions = [
            ("view_purchase_costs", "Can view purchase costs and margins"),
            ("products_manage", "Can manage products and prices"),
            ("stock_view", "Can view stock"),
            ("stock_manage", "Can manage stock"),
            ("purchases_manage", "Can manage purchases and suppliers"),
            ("cash_manage", "Can manage cash sessions"),
            ("customers_view", "Can view customers and credit"),
            ("customers_manage", "Can manage customers and credit"),
            ("expenses_manage", "Can manage expenses"),
            ("reports_view", "Can view reports and exports"),
            ("discount_approve", "Can approve discounts above limit"),
            ("below_cost_approve", "Can approve sales below cost"),
            ("credit_approve", "Can approve credit exceptions"),
            ("cash_force_close", "Can force close cash sessions"),
            ("dashboard_view", "Can view dashboard"),
            ("users_manage", "Can manage users"),
            ("users_view", "Can view users"),
            ("users_create", "Can create users"),
            ("users_update", "Can update users"),
            ("users_deactivate", "Can deactivate users"),
            ("users_reactivate", "Can reactivate users"),
            ("users_assign_roles", "Can assign user roles"),
            ("users_manage_permissions", "Can manage user permissions"),
            ("stores_manage", "Can manage stores"),
            ("stores_view", "Can view stores"),
            ("settings_view", "Can view settings"),
            ("settings_business_update", "Can update business settings"),
            ("settings_store_update", "Can update store settings"),
            ("settings_cash_update", "Can update cash settings"),
            ("products_view", "Can view products"),
            ("products_create", "Can create products"),
            ("products_update", "Can update products"),
            ("products_delete", "Can delete products"),
            ("products_price_purchase", "Can update purchase prices"),
            ("products_price_sale", "Can update sale prices"),
            ("categories_manage", "Can manage product categories"),
            ("stock_entry", "Can record stock receipts"),
            ("stock_exit", "Can record stock issues"),
            ("stock_adjust", "Can adjust stock"),
            ("inventory_count", "Can count stock"),
            ("inventory_validate", "Can validate stock counts"),
            ("stock_movements_view", "Can view stock movements"),
            ("stock_other_stores", "Can view stock in other stores"),
            ("sales_recent_view", "Can view recent sales"),
            ("sales_other_cashiers", "Can view sales by other cashiers"),
            ("sales_export", "Can export sales"),
            ("cash_open", "Can open a cash session"),
            ("cash_own_view", "Can view own cash sessions"),
            ("cash_other_view", "Can view other cash sessions"),
            ("cash_record_in", "Can record cash receipts"),
            ("cash_record_out", "Can record cash withdrawals"),
            ("cash_close_own", "Can close own cash sessions"),
            ("cash_close_other", "Can close other cash sessions"),
            ("cash_variance_view", "Can view cash variances"),
            ("purchases_view", "Can view purchases"),
            ("purchases_create", "Can create purchases"),
            ("purchases_update", "Can update purchases"),
            ("purchases_validate", "Can validate purchases"),
            ("purchases_cancel", "Can cancel purchases"),
            ("purchases_history", "Can view purchase history"),
            ("customers_create", "Can create customers"),
            ("customers_update", "Can update customers"),
            ("customers_delete", "Can delete customers"),
            ("customers_history", "Can view customer history"),
            ("suppliers_view", "Can view suppliers"),
            ("suppliers_create", "Can create suppliers"),
            ("suppliers_update", "Can update suppliers"),
            ("suppliers_delete", "Can delete suppliers"),
            ("suppliers_history", "Can view supplier history"),
            ("receivables_view", "Can view receivables"),
            ("receivables_manage", "Can manage receivables"),
            ("payments_view", "Can view payments"),
            ("payments_record", "Can record payments"),
            ("payments_update", "Can update payments"),
            ("payments_verify", "Can verify payments"),
            ("expenses_view", "Can view expenses"),
            ("expenses_create", "Can create expenses"),
            ("expenses_update", "Can update expenses"),
            ("expenses_delete", "Can delete expenses"),
            ("expenses_validate", "Can validate expenses"),
            ("reports_sales_view", "Can view sales reports"),
            ("reports_stock_view", "Can view stock reports"),
            ("reports_financial_view", "Can view financial reports"),
            ("reports_export", "Can export reports"),
            ("central_warehouse_view", "Can view the central warehouse"),
            ("central_stock_view", "Can view central stock"),
            ("central_stock_manage", "Can manage central warehouse stock"),
            ("central_movements_view", "Can view central warehouse movements"),
            ("central_transfer_create", "Can dispatch central warehouse transfers"),
            ("central_transfer_history", "Can view central transfer history"),
            ("central_transfer_validate", "Can validate central transfers"),
            ("central_transfer_receive", "Can confirm central transfer receipts"),
            ("central_purchase_receive", "Can receive purchases into the central warehouse"),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(id=1), name="chk_bs_singleton"),
            models.CheckConstraint(condition=Q(vat_rate__gte=0, vat_rate__lte=100), name="chk_bs_vat"),
            models.CheckConstraint(
                condition=Q(discount_approval_limit__gte=0, discount_approval_limit__lte=100),
                name="chk_bs_discount",
            ),
            models.CheckConstraint(condition=Q(password_min_length__gte=8), name="chk_bs_pwd"),
        ]


class Store(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    code = models.CharField(max_length=32)
    name = models.CharField(max_length=160)
    manager_name = models.CharField(max_length=160, null=True, blank=True)
    phone = models.CharField(max_length=32, null=True, blank=True)
    location = models.CharField(max_length=255)
    address = models.CharField(max_length=500, null=True, blank=True)
    invoice_prefix = models.CharField(max_length=8)
    invoice_format = models.CharField(
        max_length=16,
        default="A4",
        choices=(("A4", "A4"), ("ticket_80mm", "Ticket 80 mm")),
    )
    next_sale_no = models.PositiveBigIntegerField(default=1)
    next_purchase_no = models.PositiveBigIntegerField(default=1)
    next_expense_no = models.PositiveBigIntegerField(default=1)
    status = models.CharField(
        max_length=16,
        default="active",
        choices=(("active", "Active"), ("inactive", "Inactive")),
    )
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "stores"
        constraints = [
            models.UniqueConstraint(fields=("code",), name="uq_stores_code"),
            models.UniqueConstraint(fields=("name",), name="uq_stores_name"),
            models.UniqueConstraint(fields=("invoice_prefix",), name="uq_stores_prefix"),
            models.CheckConstraint(
                condition=Q(status__in=("active", "inactive")),
                name="chk_stores_status",
            ),
            models.CheckConstraint(
                condition=Q(invoice_format__in=("A4", "ticket_80mm")),
                name="chk_stores_format",
            ),
        ]


class CentralWarehouse(models.Model):
    """The single company-wide warehouse for this database/company."""
    id = UnsignedTinyIntegerField(primary_key=True, default=1)
    name = models.CharField(max_length=160, default="Dépôt central")
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "central_warehouses"
        constraints = [models.CheckConstraint(condition=Q(id=1), name="chk_single_central_warehouse")]


class DocumentSequence(models.Model):
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="document_sequences")
    document_type = models.CharField(max_length=24)
    next_number = models.PositiveBigIntegerField(default=1)

    class Meta:
        db_table = "document_sequences"
        constraints = [
            models.UniqueConstraint(fields=("store", "document_type"), name="uq_doc_seq_store_type"),
            models.CheckConstraint(condition=Q(next_number__gte=1), name="chk_doc_seq_next"),
        ]


class UserStore(models.Model):
    pk = models.CompositePrimaryKey("user", "store")
    user = models.ForeignKey(
        "stockmanager.User",
        db_column="user_id",
        on_delete=models.CASCADE,
        db_index=False,
        related_name="store_assignments",
    )
    store = models.ForeignKey(
        Store,
        db_column="store_id",
        on_delete=models.CASCADE,
        db_index=False,
        related_name="user_assignments",
    )
    is_default = models.BooleanField(default=False)
    created_at = CurrentTimestampDateTimeField()

    class Meta:
        db_table = "user_stores"
        indexes = [models.Index(fields=("store",), name="idx_us_store")]


class ProductCategory(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    name = models.CharField(max_length=100)
    status = models.CharField(
        max_length=16,
        default="active",
        choices=(("active", "Active"), ("inactive", "Inactive")),
    )
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "product_categories"
        constraints = [
            models.UniqueConstraint(fields=("name",), name="uq_pcat_name"),
            models.CheckConstraint(
                condition=Q(status__in=("active", "inactive")),
                name="chk_pcat_status",
            ),
        ]


def validate_product_image_size(image):
    if image.size > 5 * 1024 * 1024:
        raise ValidationError("L’image ne doit pas dépasser 5 Mo.")


class Product(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    category = models.ForeignKey(
        ProductCategory,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="products",
    )
    code = models.CharField(max_length=64)
    barcode = models.CharField(max_length=64, null=True, blank=True)
    name = models.CharField(max_length=200)
    description = models.TextField(null=True, blank=True)
    image = models.ImageField(
        upload_to="product-images/",
        blank=True,
        null=True,
        validators=[
            FileExtensionValidator(allowed_extensions=("jpg", "jpeg", "png", "webp")),
            validate_product_image_size,
        ],
    )
    unit = models.CharField(max_length=32, default="unite")
    retail_price = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    wholesale_price = models.DecimalField(max_digits=18, decimal_places=2, null=True, blank=True)
    status = models.CharField(
        max_length=16,
        default="active",
        choices=(("active", "Active"), ("inactive", "Inactive")),
    )
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "products"
        indexes = [
            models.Index(fields=("name",), name="idx_products_name"),
            models.Index(fields=("category", "status"), name="idx_products_category_status"),
        ]
        constraints = [
            models.UniqueConstraint(fields=("code",), name="uq_products_code"),
            models.UniqueConstraint(fields=("barcode",), name="uq_products_barcode"),
            models.CheckConstraint(
                condition=Q(status__in=("active", "inactive")),
                name="chk_products_status",
            ),
            models.CheckConstraint(
                condition=Q(retail_price__gte=0)
                & (Q(wholesale_price__isnull=True) | Q(wholesale_price__gte=0)),
                name="chk_products_prices",
            ),
        ]


class StoreProduct(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    store = models.ForeignKey(
        Store,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="store_products",
    )
    product = models.ForeignKey(
        Product,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="store_products",
    )
    on_hand_quantity = models.DecimalField(max_digits=18, decimal_places=3, default=0)
    reorder_level = models.DecimalField(max_digits=18, decimal_places=3, default=12)
    average_cost = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "store_products"
        constraints = [
            models.UniqueConstraint(fields=("store", "product"), name="uq_sp_store_product"),
            models.CheckConstraint(
                condition=Q(on_hand_quantity__gte=0, reorder_level__gte=0, average_cost__gte=0),
                name="chk_sp_qty",
            ),
        ]
        indexes = [
            models.Index(fields=("product",), name="idx_sp_product"),
            models.Index(fields=("store", "on_hand_quantity"), name="idx_sp_store_qty"),
        ]


class CentralWarehouseStock(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    warehouse = models.ForeignKey(CentralWarehouse, on_delete=models.PROTECT, related_name="stocks")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="central_warehouse_stocks")
    on_hand_quantity = models.DecimalField(max_digits=18, decimal_places=3, default=0)
    average_cost = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "central_warehouse_stocks"
        constraints = [
            models.UniqueConstraint(fields=("warehouse", "product"), name="uq_cw_stock_product"),
            models.CheckConstraint(condition=Q(on_hand_quantity__gte=0, average_cost__gte=0), name="chk_cw_stock_values"),
        ]
        indexes = [models.Index(fields=("product", "on_hand_quantity"), name="idx_cw_stock_product_qty")]


class Customer(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    name = models.CharField(max_length=160)
    customer_type = models.CharField(
        max_length=16,
        default="retail",
        choices=(("retail", "Retail"), ("wholesale", "Wholesale")),
    )
    phone = models.CharField(max_length=32, null=True, blank=True)
    email = models.EmailField(max_length=254, null=True, blank=True)
    address = models.CharField(max_length=500, null=True, blank=True)
    credit_limit = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    status = models.CharField(
        max_length=16,
        default="active",
        choices=(("active", "Active"), ("inactive", "Inactive")),
    )
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "customers"
        indexes = [
            models.Index(fields=("name",), name="idx_customers_name"),
            models.Index(fields=("phone",), name="idx_customers_phone"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(customer_type__in=("retail", "wholesale")),
                name="chk_customers_type",
            ),
            models.CheckConstraint(
                condition=Q(status__in=("active", "inactive")),
                name="chk_customers_status",
            ),
            models.CheckConstraint(condition=Q(credit_limit__gte=0), name="chk_customers_credit"),
        ]


class Supplier(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    name = models.CharField(max_length=160)
    contact_name = models.CharField(max_length=160, null=True, blank=True)
    phone = models.CharField(max_length=32)
    email = models.EmailField(max_length=254, null=True, blank=True)
    address = models.CharField(max_length=500, null=True, blank=True)
    status = models.CharField(
        max_length=16,
        default="active",
        choices=(("active", "Active"), ("inactive", "Inactive")),
    )
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "suppliers"
        indexes = [
            models.Index(fields=("name",), name="idx_suppliers_name"),
            models.Index(fields=("phone",), name="idx_suppliers_phone"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(status__in=("active", "inactive")),
                name="chk_suppliers_status",
            ),
        ]


class CashSession(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        CLOSED = "closed", "Closed"

    id = UnsignedBigAutoField(primary_key=True)
    store = models.ForeignKey(
        Store,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="cash_sessions",
    )
    opened_by = models.ForeignKey(
        "stockmanager.User",
        db_index=False,
        on_delete=models.PROTECT,
        related_name="opened_cash_sessions",
    )
    closed_by = models.ForeignKey(
        "stockmanager.User",
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="closed_cash_sessions",
    )
    status = models.CharField(max_length=12, default=Status.OPEN, choices=Status.choices)
    opened_at = models.DateTimeField()
    closed_at = models.DateTimeField(null=True, blank=True)
    opening_amount = models.DecimalField(max_digits=18, decimal_places=2)
    opening_note = models.CharField(max_length=500, blank=True, default="")
    expected_amount = models.DecimalField(max_digits=18, decimal_places=2, null=True, blank=True)
    counted_amount = models.DecimalField(max_digits=18, decimal_places=2, null=True, blank=True)
    variance_amount = models.DecimalField(max_digits=18, decimal_places=2, null=True, blank=True)
    closing_note = models.CharField(max_length=500, null=True, blank=True)
    open_flag = models.GeneratedField(
        expression=Case(
            When(status="open", then=Value(1)),
            default=Value(None),
            output_field=UnsignedTinyIntegerField(),
        ),
        output_field=UnsignedTinyIntegerField(null=True),
        db_persist=True,
    )
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "cash_sessions"
        constraints = [
            models.UniqueConstraint(fields=("store", "open_flag"), name="uq_cash_one_open_per_store"),
            models.CheckConstraint(
                condition=Q(status__in=("open", "closed")),
                name="chk_csess_status",
            ),
            models.CheckConstraint(condition=Q(opening_amount__gte=0), name="chk_csess_amount"),
        ]
        indexes = [
            models.Index(fields=("opened_by", "opened_at"), name="idx_csess_opened_by"),
            models.Index(fields=("closed_by",), name="idx_csess_closed_by"),
            models.Index(fields=("closed_at",), name="idx_csess_closed_at"),
        ]


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, full_name, password=None, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        if not full_name:
            raise ValueError("A full name is required.")
        user = self.model(
            email=self.normalize_email(email),
            full_name=full_name,
            **extra_fields,
        )
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, full_name, password=None, **extra_fields):
        extra_fields.setdefault("role", User.Role.OWNER)
        extra_fields.setdefault("status", User.Status.ACTIVE)
        if extra_fields["role"] != User.Role.OWNER:
            raise ValueError("A superuser must have the owner role.")
        if extra_fields["status"] != User.Status.ACTIVE:
            raise ValueError("A superuser must be active.")
        return self.create_user(email, full_name, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    class Role(models.TextChoices):
        OWNER = "owner", "Owner"
        MANAGER = "manager", "Manager"
        CASHIER = "cashier", "Cashier"
        STOREKEEPER = "storekeeper", "Storekeeper"
        ACCOUNTANT = "accountant", "Accountant"
        CUSTOM = "custom", "Custom user"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        INACTIVE = "inactive", "Inactive"

    id = UnsignedBigAutoField(primary_key=True)
    password = models.CharField(max_length=128, db_column="password_hash")
    last_login = models.DateTimeField(null=True, blank=True, db_column="last_login_at")
    is_superuser = property(lambda user: user.role == User.Role.OWNER)
    full_name = models.CharField(max_length=160)
    email = models.EmailField(max_length=254)
    phone = models.CharField(max_length=32, null=True, blank=True)
    role = models.CharField(max_length=16, default=Role.CASHIER, choices=Role.choices)
    status = models.CharField(max_length=16, default=Status.ACTIVE, choices=Status.choices)
    discount_limit_percent = models.DecimalField(max_digits=5, decimal_places=2, default=5)
    last_login_at = property(lambda user: user.last_login, lambda user, value: setattr(user, "last_login", value))
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()
    stores = models.ManyToManyField(
        Store,
        through=UserStore,
        through_fields=("user", "store"),
        related_name="users",
    )

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    @property
    def is_active(self):
        return self.status == self.Status.ACTIVE

    @property
    def is_staff(self):
        return self.role in (self.Role.OWNER, self.Role.MANAGER)

    @property
    def password_hash(self):
        return self.password

    @password_hash.setter
    def password_hash(self, value):
        self.password = value

    class Meta:
        db_table = "users"
        indexes = [models.Index(fields=("status",), name="idx_users_status")]
        constraints = [
            models.UniqueConstraint(fields=("email",), name="uq_users_email"),
            models.CheckConstraint(
                condition=Q(role__in=("owner", "manager", "cashier", "storekeeper", "accountant", "custom")),
                name="chk_users_role",
            ),
            models.CheckConstraint(
                condition=Q(status__in=("active", "inactive")),
                name="chk_users_status",
            ),
            models.CheckConstraint(
                condition=Q(discount_limit_percent__gte=0, discount_limit_percent__lte=100),
                name="chk_users_discount",
            ),
        ]


class Sale(models.Model):
    class SaleType(models.TextChoices):
        RETAIL = "retail", "Retail"
        WHOLESALE = "wholesale", "Wholesale"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"
        REFUNDED = "refunded", "Refunded"

    class CreditStatus(models.TextChoices):
        NONE = "none", "None"
        OPEN = "open", "Open"
        DISPUTED = "disputed", "Disputed"
        WRITTEN_OFF = "written_off", "Written off"

    id = UnsignedBigAutoField(primary_key=True)
    store = models.ForeignKey(Store, db_index=False, on_delete=models.PROTECT, related_name="sales")
    sale_number = models.CharField(max_length=40)
    customer = models.ForeignKey(
        Customer,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="sales",
    )
    cashier = models.ForeignKey(
        User,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="sales",
    )
    cash_session = models.ForeignKey(
        CashSession,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="sales",
    )
    sale_type = models.CharField(max_length=16, default=SaleType.RETAIL, choices=SaleType.choices)
    status = models.CharField(max_length=16, default=Status.DRAFT, choices=Status.choices)
    sold_at = models.DateTimeField()
    subtotal = models.DecimalField(max_digits=18, decimal_places=2)
    discount_amount = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=18, decimal_places=2)
    amount_received = models.DecimalField(max_digits=18, decimal_places=2, null=True, blank=True)
    change_amount = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    due_at = models.DateTimeField(null=True, blank=True)
    credit_status = models.CharField(
        max_length=16,
        default=CreditStatus.NONE,
        choices=CreditStatus.choices,
    )
    writeoff_reason = models.CharField(max_length=500, null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(
        "stockmanager.User",
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="cancelled_sales",
    )
    cancellation_reason = models.CharField(max_length=500, null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "sales"
        permissions = [
            ("sales_view", "Can view sales"),
            ("sales_create", "Can create sales"),
            ("sales_history", "Can view sales history"),
            ("sales_detail", "Can view sale details"),
            ("sales_cancel", "Can cancel sales"),
            ("sales_stats", "Can view sales statistics"),
        ]
        constraints = [
            models.UniqueConstraint(fields=("store", "sale_number"), name="uq_sales_store_number"),
            models.CheckConstraint(
                condition=Q(sale_type__in=("retail", "wholesale")),
                name="chk_sales_type",
            ),
            models.CheckConstraint(
                condition=Q(status__in=("draft", "completed", "cancelled", "refunded")),
                name="chk_sales_status",
            ),
            models.CheckConstraint(
                condition=Q(credit_status__in=("none", "open", "disputed", "written_off")),
                name="chk_sales_credit",
            ),
            models.CheckConstraint(
                condition=Q(
                    subtotal__gte=0,
                    discount_amount__gte=0,
                    tax_amount__gte=0,
                    total_amount__gte=0,
                    change_amount__gte=0,
                ),
                name="chk_sales_amounts",
            ),
        ]
        indexes = [
            models.Index(fields=("store", "sold_at"), name="idx_sales_store_date"),
            models.Index(fields=("customer", "sold_at"), name="idx_sales_customer_date"),
            models.Index(fields=("cashier", "sold_at"), name="idx_sales_cashier_date"),
            models.Index(fields=("cash_session",), name="idx_sales_session"),
            models.Index(fields=("credit_status", "due_at"), name="idx_sales_credit"),
        ]


class SaleItem(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    sale = models.ForeignKey(Sale, db_index=False, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey(Product, db_index=False, on_delete=models.PROTECT, related_name="sale_items")
    product_code_snapshot = models.CharField(max_length=64)
    product_name_snapshot = models.CharField(max_length=200)
    unit_snapshot = models.CharField(max_length=32)
    quantity = models.DecimalField(max_digits=18, decimal_places=3)
    unit_price = models.DecimalField(max_digits=18, decimal_places=2)
    unit_cost_snapshot = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    line_total = models.DecimalField(max_digits=18, decimal_places=2)

    class Meta:
        db_table = "sale_items"
        indexes = [
            models.Index(fields=("sale",), name="idx_si_sale"),
            models.Index(fields=("product",), name="idx_si_product"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(
                    quantity__gt=0,
                    unit_price__gte=0,
                    unit_cost_snapshot__gte=0,
                    discount_amount__gte=0,
                    line_total__gte=0,
                ),
                name="chk_si_amounts",
            ),
        ]


class Purchase(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        RECEIVED = "received", "Received"
        CANCELLED = "cancelled", "Cancelled"

    id = UnsignedBigAutoField(primary_key=True)
    store = models.ForeignKey(Store, db_index=False, on_delete=models.PROTECT, related_name="purchases")
    supplier = models.ForeignKey(
        Supplier,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="purchases",
    )
    purchase_number = models.CharField(max_length=40)
    supplier_invoice_number = models.CharField(max_length=80, null=True, blank=True)
    status = models.CharField(max_length=16, default=Status.DRAFT, choices=Status.choices)
    ordered_at = models.DateTimeField()
    received_at = models.DateTimeField(null=True, blank=True)
    subtotal = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    shipping_cost = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    due_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    created_by = models.ForeignKey(
        User,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="created_purchases",
    )
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "purchases"
        constraints = [
            models.UniqueConstraint(fields=("store", "purchase_number"), name="uq_purchases_store_number"),
            models.CheckConstraint(
                condition=Q(status__in=("draft", "received", "cancelled")),
                name="chk_purchases_status",
            ),
            models.CheckConstraint(
                condition=Q(
                    subtotal__gte=0,
                    shipping_cost__gte=0,
                    tax_amount__gte=0,
                    total_amount__gte=0,
                ),
                name="chk_purchases_amounts",
            ),
        ]
        indexes = [
            models.Index(fields=("supplier", "ordered_at"), name="idx_purchases_supplier_date"),
            models.Index(fields=("store", "status", "ordered_at"), name="idx_purchases_store_status"),
            models.Index(fields=("created_by",), name="idx_purchases_created_by"),
        ]


class PurchaseItem(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    purchase = models.ForeignKey(Purchase, db_index=False, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey(
        Product,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="purchase_items",
    )
    product_code_snapshot = models.CharField(max_length=64)
    product_name_snapshot = models.CharField(max_length=200)
    unit_snapshot = models.CharField(max_length=32)
    quantity = models.DecimalField(max_digits=18, decimal_places=3)
    unit_cost = models.DecimalField(max_digits=18, decimal_places=2)
    discount_amount = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    line_total = models.DecimalField(max_digits=18, decimal_places=2)

    class Meta:
        db_table = "purchase_items"
        indexes = [
            models.Index(fields=("purchase",), name="idx_pi_purchase"),
            models.Index(fields=("product",), name="idx_pi_product"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(
                    quantity__gt=0,
                    unit_cost__gte=0,
                    discount_amount__gte=0,
                    line_total__gte=0,
                ),
                name="chk_pi_amounts",
            ),
        ]


class StockTransfer(models.Model):
    class Status(models.TextChoices):
        IN_TRANSIT = "in_transit", "In transit"
        RECEIVED = "received", "Received"
        CANCELLED = "cancelled", "Cancelled"

    id = UnsignedBigAutoField(primary_key=True)
    source_store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="outgoing_transfers")
    destination_store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="incoming_transfers")
    transfer_number = models.CharField(max_length=40)
    status = models.CharField(max_length=20, default=Status.IN_TRANSIT, choices=Status.choices)
    reason = models.CharField(max_length=500)
    shipped_at = models.DateTimeField()
    received_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="created_stock_transfers")
    received_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="received_stock_transfers",
    )
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "stock_transfers"
        constraints = [
            models.UniqueConstraint(fields=("source_store", "transfer_number"), name="uq_transfer_source_number"),
            models.CheckConstraint(condition=~Q(source_store=models.F("destination_store")), name="chk_transfer_stores"),
            models.CheckConstraint(
                condition=Q(status__in=("in_transit", "received", "cancelled")),
                name="chk_transfer_status",
            ),
        ]
        indexes = [
            models.Index(fields=("destination_store", "status"), name="idx_transfer_dest_status"),
            models.Index(fields=("source_store", "shipped_at"), name="idx_transfer_source_date"),
        ]


class StockTransferItem(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    transfer = models.ForeignKey(StockTransfer, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="stock_transfer_items")
    quantity_sent = models.DecimalField(max_digits=18, decimal_places=3)
    quantity_received = models.DecimalField(max_digits=18, decimal_places=3, null=True, blank=True)
    unit_cost_snapshot = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    created_at = CurrentTimestampDateTimeField()

    class Meta:
        db_table = "stock_transfer_items"
        constraints = [
            models.UniqueConstraint(fields=("transfer", "product"), name="uq_transfer_item_product"),
            models.CheckConstraint(condition=Q(quantity_sent__gt=0), name="chk_transfer_item_sent"),
            models.CheckConstraint(
                condition=Q(quantity_received__isnull=True) | Q(quantity_received__gte=0),
                name="chk_transfer_item_received",
            ),
            models.CheckConstraint(condition=Q(unit_cost_snapshot__gte=0), name="chk_transfer_item_cost"),
        ]
        indexes = [models.Index(fields=("product",), name="idx_transfer_item_product")]


class CentralWarehouseReceipt(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    warehouse = models.ForeignKey(CentralWarehouse, on_delete=models.PROTECT, related_name="receipts")
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name="central_receipts")
    receipt_number = models.CharField(max_length=40, unique=True, null=True, blank=True)
    supplier_invoice_number = models.CharField(max_length=80, null=True, blank=True)
    received_at = models.DateTimeField()
    subtotal = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    shipping_cost = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    notes = models.TextField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="central_receipts")
    created_at = CurrentTimestampDateTimeField()

    class Meta:
        db_table = "central_warehouse_receipts"
        indexes = [models.Index(fields=("received_at",), name="idx_cwr_received_date")]
        constraints = [models.CheckConstraint(condition=Q(subtotal__gte=0, shipping_cost__gte=0, total_amount__gte=0), name="chk_cwr_amounts")]


class CentralWarehouseReceiptItem(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    receipt = models.ForeignKey(CentralWarehouseReceipt, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="central_receipt_items")
    quantity = models.DecimalField(max_digits=18, decimal_places=3)
    unit_cost = models.DecimalField(max_digits=18, decimal_places=2)
    line_total = models.DecimalField(max_digits=18, decimal_places=2)

    class Meta:
        db_table = "central_warehouse_receipt_items"
        constraints = [
            models.UniqueConstraint(fields=("receipt", "product"), name="uq_cwri_receipt_product"),
            models.CheckConstraint(condition=Q(quantity__gt=0, unit_cost__gte=0, line_total__gte=0), name="chk_cwri_amounts"),
        ]


class CentralStockTransfer(models.Model):
    class Status(models.TextChoices):
        IN_TRANSIT = "in_transit", "In transit"
        RECEIVED = "received", "Received"

    id = UnsignedBigAutoField(primary_key=True)
    warehouse = models.ForeignKey(CentralWarehouse, on_delete=models.PROTECT, related_name="transfers")
    destination_store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="central_transfers")
    transfer_number = models.CharField(max_length=40, unique=True, null=True, blank=True)
    status = models.CharField(max_length=20, default=Status.IN_TRANSIT, choices=Status.choices)
    reason = models.CharField(max_length=500)
    shipped_at = models.DateTimeField()
    received_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="central_transfers_created")
    received_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.PROTECT, related_name="central_transfers_received")
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "central_stock_transfers"
        constraints = [models.CheckConstraint(condition=Q(status__in=("in_transit", "received")), name="chk_cst_status")]
        indexes = [models.Index(fields=("destination_store", "status"), name="idx_cst_dest_status"), models.Index(fields=("shipped_at",), name="idx_cst_shipped_date")]


class CentralStockTransferItem(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    transfer = models.ForeignKey(CentralStockTransfer, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="central_transfer_items")
    quantity_sent = models.DecimalField(max_digits=18, decimal_places=3)
    quantity_received = models.DecimalField(max_digits=18, decimal_places=3, null=True, blank=True)
    unit_cost_snapshot = models.DecimalField(max_digits=18, decimal_places=2, default=0)

    class Meta:
        db_table = "central_stock_transfer_items"
        constraints = [
            models.UniqueConstraint(fields=("transfer", "product"), name="uq_csti_transfer_product"),
            models.CheckConstraint(condition=Q(quantity_sent__gt=0), name="chk_csti_sent_qty"),
            models.CheckConstraint(condition=Q(quantity_received__isnull=True) | Q(quantity_received__gte=0), name="chk_csti_received_qty"),
            models.CheckConstraint(condition=Q(unit_cost_snapshot__gte=0), name="chk_csti_cost"),
        ]
        indexes = [models.Index(fields=("product",), name="idx_csti_product")]


class CentralInboundTransfer(models.Model):
    class Status(models.TextChoices):
        IN_TRANSIT = "in_transit", "In transit"
        RECEIVED = "received", "Received"

    id = UnsignedBigAutoField(primary_key=True)
    warehouse = models.ForeignKey(CentralWarehouse, on_delete=models.PROTECT, related_name="inbound_transfers")
    source_store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="central_inbound_transfers")
    transfer_number = models.CharField(max_length=40, unique=True, null=True, blank=True)
    status = models.CharField(max_length=20, default=Status.IN_TRANSIT, choices=Status.choices)
    reason = models.CharField(max_length=500)
    shipped_at = models.DateTimeField()
    received_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="central_inbound_transfers_created")
    received_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="central_inbound_transfers_received",
    )
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "central_inbound_transfers"
        constraints = [models.CheckConstraint(condition=Q(status__in=("in_transit", "received")), name="chk_cit_status")]
        indexes = [models.Index(fields=("source_store", "shipped_at"), name="idx_cit_source_date")]


class CentralInboundTransferItem(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    transfer = models.ForeignKey(CentralInboundTransfer, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="central_inbound_transfer_items")
    quantity_sent = models.DecimalField(max_digits=18, decimal_places=3)
    quantity_received = models.DecimalField(max_digits=18, decimal_places=3, null=True, blank=True)
    unit_cost_snapshot = models.DecimalField(max_digits=18, decimal_places=2, default=0)

    class Meta:
        db_table = "central_inbound_transfer_items"
        constraints = [
            models.UniqueConstraint(fields=("transfer", "product"), name="uq_cit_item_product"),
            models.CheckConstraint(condition=Q(quantity_sent__gt=0), name="chk_cit_sent_qty"),
            models.CheckConstraint(
                condition=Q(quantity_received__isnull=True) | Q(quantity_received__gte=0),
                name="chk_cit_received_qty",
            ),
            models.CheckConstraint(condition=Q(unit_cost_snapshot__gte=0), name="chk_cit_cost"),
        ]
        indexes = [models.Index(fields=("product",), name="idx_cit_item_product")]


class CentralWarehouseMovement(models.Model):
    class MovementType(models.TextChoices):
        RECEIPT = "receipt", "Receipt"
        TRANSFER_IN = "transfer_in", "Transfer in"
        TRANSFER_OUT = "transfer_out", "Transfer out"
        ADJUSTMENT = "adjustment", "Adjustment"

    id = UnsignedBigAutoField(primary_key=True)
    warehouse = models.ForeignKey(CentralWarehouse, on_delete=models.PROTECT, related_name="movements")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="central_warehouse_movements")
    movement_type = models.CharField(max_length=16, choices=MovementType.choices)
    quantity_delta = models.DecimalField(max_digits=18, decimal_places=3)
    unit_cost = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    reason = models.CharField(max_length=500)
    occurred_at = models.DateTimeField()
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="central_warehouse_movements")
    receipt_item = models.ForeignKey(CentralWarehouseReceiptItem, null=True, blank=True, on_delete=models.PROTECT, related_name="movements")
    transfer_item = models.ForeignKey(CentralStockTransferItem, null=True, blank=True, on_delete=models.PROTECT, related_name="movements")
    created_at = CurrentTimestampDateTimeField()

    class Meta:
        db_table = "central_warehouse_movements"
        constraints = [
            models.CheckConstraint(condition=~Q(quantity_delta=0), name="chk_cwm_nonzero_delta"),
            models.CheckConstraint(condition=Q(unit_cost__gte=0), name="chk_cwm_cost"),
            models.CheckConstraint(condition=Q(movement_type__in=("receipt", "transfer_in", "transfer_out", "adjustment")), name="chk_cwm_type"),
            models.CheckConstraint(condition=Q(receipt_item__isnull=True) | Q(transfer_item__isnull=True), name="chk_cwm_single_reference"),
            models.UniqueConstraint(fields=("receipt_item",), name="uq_cwm_receipt_item"),
            models.UniqueConstraint(fields=("transfer_item",), name="uq_cwm_transfer_item"),
        ]
        indexes = [models.Index(fields=("warehouse", "product", "occurred_at"), name="idx_cwm_stock_date")]


class InventoryCount(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    id = UnsignedBigAutoField(primary_key=True)
    store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="inventory_counts")
    count_number = models.CharField(max_length=40)
    status = models.CharField(max_length=16, default=Status.DRAFT, choices=Status.choices)
    started_at = models.DateTimeField()
    completed_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="created_inventory_counts")
    validated_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="validated_inventory_counts",
    )
    validated_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "inventory_counts"
        constraints = [
            models.UniqueConstraint(fields=("store", "count_number"), name="uq_inventory_store_number"),
            models.CheckConstraint(
                condition=Q(status__in=("draft", "completed", "cancelled")),
                name="chk_inventory_status",
            ),
        ]
        indexes = [models.Index(fields=("store", "status", "started_at"), name="idx_inventory_store_status")]


class InventoryCountLine(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    inventory_count = models.ForeignKey(InventoryCount, on_delete=models.PROTECT, related_name="lines")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="inventory_count_lines")
    expected_quantity = models.DecimalField(max_digits=18, decimal_places=3)
    counted_quantity = models.DecimalField(max_digits=18, decimal_places=3, null=True, blank=True)
    difference_quantity = models.DecimalField(max_digits=18, decimal_places=3, null=True, blank=True)
    reason = models.CharField(max_length=500, null=True, blank=True)
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "inventory_count_lines"
        constraints = [
            models.UniqueConstraint(fields=("inventory_count", "product"), name="uq_inventory_line_product"),
            models.CheckConstraint(condition=Q(expected_quantity__gte=0), name="chk_inventory_expected"),
            models.CheckConstraint(
                condition=Q(counted_quantity__isnull=True) | Q(counted_quantity__gte=0),
                name="chk_inventory_counted",
            ),
        ]
        indexes = [models.Index(fields=("product",), name="idx_inventory_line_product")]


class StockMovement(models.Model):
    class MovementType(models.TextChoices):
        RECEIPT = "receipt", "Receipt"
        SALE = "sale", "Sale"
        RETURN = "return", "Return"
        TRANSFER_OUT = "transfer_out", "Transfer out"
        TRANSFER_IN = "transfer_in", "Transfer in"
        ADJUSTMENT = "adjustment", "Adjustment"
        DAMAGE = "damage", "Damage"
        EXPIRY = "expiry", "Expiry"
        INVENTORY = "inventory", "Inventory"

    id = UnsignedBigAutoField(primary_key=True)
    store = models.ForeignKey(Store, db_index=False, on_delete=models.PROTECT, related_name="stock_movements")
    product = models.ForeignKey(
        Product,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="stock_movements",
    )
    movement_type = models.CharField(max_length=16, choices=MovementType.choices)
    quantity_delta = models.DecimalField(max_digits=18, decimal_places=3)
    unit_cost = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    reason = models.CharField(max_length=500, null=True, blank=True)
    occurred_at = models.DateTimeField()
    created_by = models.ForeignKey(
        User,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="stock_movements",
    )
    sale_item = models.ForeignKey(
        SaleItem,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="stock_movements",
    )
    purchase_item = models.ForeignKey(
        PurchaseItem,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="stock_movements",
    )
    transfer_item = models.ForeignKey(
        StockTransferItem,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="stock_movements",
    )
    inventory_count_line = models.ForeignKey(
        InventoryCountLine,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="stock_movements",
    )
    created_at = CurrentTimestampDateTimeField()

    class Meta:
        db_table = "stock_movements"
        indexes = [
            models.Index(fields=("store", "product", "occurred_at"), name="idx_sm_store_product_date"),
            models.Index(fields=("product",), name="idx_sm_product"),
            models.Index(fields=("created_by",), name="idx_sm_created_by"),
            models.Index(fields=("sale_item",), name="idx_sm_sale_item"),
            models.Index(fields=("purchase_item",), name="idx_sm_purchase_item"),
            models.Index(fields=("transfer_item",), name="idx_sm_transfer_item"),
            models.Index(fields=("inventory_count_line",), name="idx_sm_inventory_line"),
        ]
        constraints = [
            models.CheckConstraint(condition=~Q(quantity_delta=0), name="chk_sm_delta"),
            models.CheckConstraint(condition=Q(unit_cost__gte=0), name="chk_sm_cost"),
            models.CheckConstraint(
                condition=Q(
                    movement_type__in=(
                        "receipt",
                        "sale",
                        "return",
                        "transfer_out",
                        "transfer_in",
                        "adjustment",
                        "damage",
                        "expiry",
                        "inventory",
                    ),
                ),
                name="chk_sm_type",
            ),
        ]


class ExpenseCategory(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    name = models.CharField(max_length=80)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "expense_categories"
        constraints = [
            models.UniqueConstraint(fields=("name",), name="uq_ec_name"),
        ]


class Expense(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        PAID = "paid", "Paid"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"

    id = UnsignedBigAutoField(primary_key=True)
    store = models.ForeignKey(Store, db_index=False, on_delete=models.PROTECT, related_name="expenses")
    expense_number = models.CharField(max_length=40)
    category = models.ForeignKey(
        ExpenseCategory,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="expenses",
    )
    description = models.CharField(max_length=500)
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    status = models.CharField(max_length=16, default=Status.PENDING, choices=Status.choices)
    occurred_at = models.DateTimeField()
    created_by = models.ForeignKey(
        User,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="created_expenses",
    )
    approved_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="approved_expenses",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(null=True, blank=True)
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "expenses"
        constraints = [
            models.UniqueConstraint(fields=("store", "expense_number"), name="uq_expenses_store_number"),
            models.CheckConstraint(condition=Q(amount__gt=0), name="chk_expenses_amount"),
            models.CheckConstraint(
                condition=Q(status__in=("pending", "approved", "paid", "rejected", "cancelled")),
                name="chk_expenses_status",
            ),
        ]
        indexes = [
            models.Index(fields=("store", "occurred_at"), name="idx_expenses_store_date"),
            models.Index(fields=("category", "occurred_at"), name="idx_expenses_cat_date"),
            models.Index(fields=("status", "occurred_at"), name="idx_expenses_status_date"),
            models.Index(fields=("created_by",), name="idx_expenses_created_by"),
            models.Index(fields=("approved_by",), name="idx_expenses_approved_by"),
        ]


class Payment(models.Model):
    class Direction(models.TextChoices):
        IN = "in", "Incoming"
        OUT = "out", "Outgoing"

    class Method(models.TextChoices):
        CASH = "cash", "Cash"
        MVOLA = "mvola", "MVola"
        ORANGE_MONEY = "orange_money", "Orange Money"
        AIRTEL_MONEY = "airtel_money", "Airtel Money"
        BANK_TRANSFER = "bank_transfer", "Bank transfer"
        CHEQUE = "cheque", "Cheque"
        CARD = "card", "Card"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        CONFIRMED = "confirmed", "Confirmed"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"

    id = UnsignedBigAutoField(primary_key=True)
    store = models.ForeignKey(Store, db_index=False, on_delete=models.PROTECT, related_name="payments")
    direction = models.CharField(max_length=8, choices=Direction.choices)
    method = models.CharField(max_length=20, choices=Method.choices)
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    reference = models.CharField(max_length=100, null=True, blank=True)
    status = models.CharField(max_length=16, default=Status.CONFIRMED, choices=Status.choices)
    paid_at = models.DateTimeField()
    customer = models.ForeignKey(
        Customer,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    supplier = models.ForeignKey(
        Supplier,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    sale = models.ForeignKey(
        Sale,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    purchase = models.ForeignKey(
        Purchase,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    expense = models.ForeignKey(
        Expense,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    cash_session = models.ForeignKey(
        CashSession,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    recorded_by = models.ForeignKey(
        User,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="recorded_payments",
    )
    verified_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="verified_payments",
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    verification_note = models.CharField(max_length=500, null=True, blank=True)
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()

    class Meta:
        db_table = "payments"
        indexes = [
            models.Index(fields=("store", "paid_at"), name="idx_pay_store_date"),
            models.Index(fields=("status", "paid_at"), name="idx_pay_status_date"),
            models.Index(fields=("reference",), name="idx_pay_reference"),
            models.Index(fields=("customer", "paid_at"), name="idx_pay_customer"),
            models.Index(fields=("supplier", "paid_at"), name="idx_pay_supplier"),
            models.Index(fields=("sale",), name="idx_pay_sale"),
            models.Index(fields=("purchase",), name="idx_pay_purchase"),
            models.Index(fields=("expense",), name="idx_pay_expense"),
            models.Index(fields=("cash_session",), name="idx_pay_session"),
            models.Index(fields=("recorded_by",), name="idx_pay_recorded_by"),
            models.Index(fields=("verified_by",), name="idx_pay_verified_by"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(direction__in=("in", "out")),
                name="chk_pay_direction",
            ),
            models.CheckConstraint(
                condition=Q(method__in=("cash", "mvola", "orange_money", "airtel_money", "bank_transfer", "cheque", "card")),
                name="chk_pay_method",
            ),
            models.CheckConstraint(condition=Q(amount__gt=0), name="chk_pay_amount"),
            models.CheckConstraint(
                condition=Q(status__in=("pending", "confirmed", "rejected", "cancelled")),
                name="chk_pay_status",
            ),
            models.CheckConstraint(
                condition=Q(sale__isnull=True) | Q(purchase__isnull=True) | Q(expense__isnull=True),
                name="chk_pay_one_target",
            ),
        ]


class CashMovement(models.Model):
    class MovementType(models.TextChoices):
        IN = "in", "Incoming"
        OUT = "out", "Outgoing"
        EXPENSE = "expense", "Expense"
        WITHDRAWAL = "withdraw", "Withdrawal"

    id = UnsignedBigAutoField(primary_key=True)
    cash_session = models.ForeignKey(
        CashSession,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="movements",
    )
    movement_type = models.CharField(max_length=8, choices=MovementType.choices)
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    reason = models.CharField(max_length=500)
    created_by = models.ForeignKey(
        User,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="cash_movements",
    )
    occurred_at = models.DateTimeField()
    created_at = CurrentTimestampDateTimeField()

    class Meta:
        db_table = "cash_movements"
        indexes = [
            models.Index(fields=("cash_session", "occurred_at"), name="idx_cm_session_date"),
            models.Index(fields=("created_by",), name="idx_cm_created_by"),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(movement_type__in=("in", "out", "expense", "withdraw")), name="chk_cm_type"),
            models.CheckConstraint(condition=Q(amount__gt=0), name="chk_cm_amount"),
        ]


class ActivityLog(models.Model):
    id = UnsignedBigAutoField(primary_key=True)
    store = models.ForeignKey(
        Store,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="activity_logs",
    )
    actor_user = models.ForeignKey(
        User,
        null=True,
        blank=True,
        db_index=False,
        on_delete=models.PROTECT,
        related_name="activity_logs",
    )
    action = models.CharField(max_length=80)
    entity_type = models.CharField(max_length=40)
    entity_id = models.CharField(max_length=64, null=True, blank=True)
    summary = models.CharField(max_length=500)
    details = models.JSONField(null=True, blank=True)
    ip_address = VarBinaryField(max_length=16, null=True, blank=True)
    created_at = CurrentTimestampDateTimeField()

    class Meta:
        db_table = "activity_logs"
        indexes = [
            models.Index(fields=("created_at",), name="idx_al_date"),
            models.Index(fields=("store", "created_at"), name="idx_al_store_date"),
            models.Index(fields=("actor_user", "created_at"), name="idx_al_actor_date"),
            models.Index(fields=("entity_type", "entity_id"), name="idx_al_entity"),
        ]


class AlertNotification(models.Model):
    class AlertType(models.TextChoices):
        LOW_STOCK = "low_stock", "Stock faible"
        OVERDUE_CREDIT = "overdue_credit", "Cr\u00e9ance en retard"
        OPEN_CASH_SESSION = "open_cash_session", "Caisse ouverte longtemps"

    id = UnsignedBigAutoField(primary_key=True)
    recipient = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="alert_notifications",
    )
    store = models.ForeignKey(
        Store,
        on_delete=models.PROTECT,
        related_name="alert_notifications",
    )
    alert_key = models.CharField(max_length=160)
    alert_type = models.CharField(max_length=32, choices=AlertType.choices)
    title = models.CharField(max_length=200)
    detail = models.CharField(max_length=500)
    is_read = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = CurrentTimestampDateTimeField()
    updated_at = AutoUpdatedTimestampDateTimeField()
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "alert_notifications"
        constraints = [
            models.UniqueConstraint(fields=("recipient", "alert_key"), name="uq_alert_recipient_key"),
            models.CheckConstraint(
                condition=Q(alert_type__in=("low_stock", "overdue_credit", "open_cash_session")),
                name="chk_alert_type",
            ),
        ]
        indexes = [
            models.Index(fields=("recipient", "is_active", "created_at"), name="idx_alert_rec_active_date"),
            models.Index(fields=("store", "is_active"), name="idx_alert_store_active"),
        ]
