from .models import User


DEFAULT_ROLE_PERMISSIONS = {
    User.Role.MANAGER: {
        "dashboard_view",
        "products_view", "products_create", "products_update", "products_price_sale", "categories_manage",
        "sales_view", "sales_create", "sales_history", "sales_detail", "sales_cancel", "sales_stats",
        "sales_recent_view", "sales_other_cashiers", "sales_export",
        "discount_approve", "below_cost_approve", "credit_approve",
        "stock_view", "stock_entry", "stock_exit", "stock_adjust", "inventory_count", "inventory_validate",
        "stock_movements_view", "stock_other_stores",
        "purchases_view", "purchases_create", "purchases_update", "purchases_validate", "purchases_cancel", "purchases_history",
        "cash_open", "cash_own_view", "cash_other_view", "cash_record_in", "cash_record_out",
        "cash_close_own", "cash_close_other", "cash_variance_view",
        "cash_force_close",
        "customers_view", "customers_create", "customers_update", "customers_delete", "customers_history",
        "suppliers_view", "suppliers_create", "suppliers_update", "suppliers_delete", "suppliers_history",
        "receivables_view", "receivables_manage", "payments_view", "payments_record", "payments_update", "payments_verify",
        "expenses_view", "expenses_create", "expenses_update", "expenses_delete", "expenses_validate",
        "reports_sales_view", "reports_stock_view", "reports_financial_view", "reports_export",
        "view_purchase_costs", "products_price_purchase",
    },
    User.Role.CASHIER: {
        "dashboard_view", "products_view",
        "sales_view", "sales_create", "sales_history", "sales_detail", "sales_recent_view",
        "cash_open", "cash_own_view", "cash_record_in", "cash_record_out", "cash_close_own",
        "customers_view", "customers_create",
    },
    User.Role.STOREKEEPER: {
        "dashboard_view", "products_view",
        "stock_view", "stock_entry", "stock_exit", "stock_adjust", "inventory_count",
        "inventory_validate", "stock_movements_view",
        "central_warehouse_view", "central_stock_view", "central_movements_view",
        "central_transfer_create", "central_transfer_validate", "central_transfer_receive",
        "central_transfer_history",
    },
    User.Role.ACCOUNTANT: {
        "dashboard_view", "sales_view", "sales_history", "sales_detail", "sales_stats",
        "purchases_view", "purchases_history",
        "customers_view", "customers_history", "suppliers_view", "suppliers_history",
        "receivables_view", "payments_view", "payments_record", "payments_verify",
        "expenses_view", "expenses_create", "expenses_update", "expenses_validate",
        "reports_sales_view", "reports_financial_view", "reports_export",
        "view_purchase_costs",
    },
    User.Role.CUSTOM: set(),
}


LEGACY_PERMISSION_EXPANSIONS = {
    "products_manage": {
        "products_view", "products_create", "products_update", "products_delete",
        "products_price_purchase", "products_price_sale", "categories_manage",
    },
    "stock_manage": {
        "stock_view", "stock_entry", "stock_exit", "stock_adjust", "inventory_count",
        "inventory_validate", "stock_movements_view",
    },
    "purchases_manage": {
        "purchases_view", "purchases_create", "purchases_update", "purchases_validate",
        "purchases_cancel", "purchases_history",
    },
    "cash_manage": {
        "cash_open", "cash_own_view", "cash_other_view", "cash_record_in", "cash_record_out",
        "cash_close_own", "cash_close_other", "cash_variance_view",
    },
    "customers_manage": {"customers_create", "customers_update", "customers_delete", "customers_history"},
    "expenses_manage": {"expenses_view", "expenses_create", "expenses_update", "expenses_delete", "expenses_validate"},
    "reports_view": {"reports_sales_view", "reports_stock_view", "reports_financial_view", "reports_export"},
    "users_manage": {
        "users_view", "users_create", "users_update", "users_deactivate", "users_reactivate",
        "users_assign_roles",
    },
    "stores_manage": {"stores_view", "settings_view", "settings_business_update", "settings_store_update"},
}


def expand_legacy_permissions(codenames):
    expanded = set()
    for codename in codenames:
        expanded.update(LEGACY_PERMISSION_EXPANSIONS.get(codename, {codename}))
    return expanded
