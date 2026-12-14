from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import api_views as views

router = DefaultRouter()
router.register("users", views.UserViewSet)
router.register("stores", views.StoreViewSet)
router.register("user-stores", views.UserStoreViewSet)
router.register("products", views.ProductViewSet)
router.register("product-categories", views.ProductCategoryViewSet)
router.register("store-products", views.StoreProductViewSet)
router.register("customers", views.CustomerViewSet)
router.register("suppliers", views.SupplierViewSet)
router.register("cash-sessions", views.CashSessionViewSet)
router.register("sales", views.SaleViewSet)
router.register("sale-items", views.SaleItemViewSet)
router.register("purchases", views.PurchaseViewSet)
router.register("purchase-items", views.PurchaseItemViewSet)
router.register("stock-movements", views.StockMovementViewSet)
router.register("stock-transfers", views.StockTransferViewSet)
router.register("central-warehouse", views.CentralWarehouseViewSet, basename="central-warehouse")
router.register("central-transfers", views.CentralStockTransferViewSet, basename="central-transfer")
router.register("central-inbound-transfers", views.CentralInboundTransferViewSet, basename="central-inbound-transfer")
router.register("inventory-counts", views.InventoryCountViewSet)
router.register("expense-categories", views.ExpenseCategoryViewSet)
router.register("expenses", views.ExpenseViewSet)
router.register("payments", views.PaymentViewSet)
router.register("cash-movements", views.CashMovementViewSet)
router.register("activity-logs", views.ActivityLogViewSet)
router.register("notifications", views.AlertNotificationViewSet)
router.register("business-settings", views.BusinessSettingsViewSet)

urlpatterns = [
    path("auth/login/", views.token_login, name="api-login"),
    path("auth/logout/", views.token_logout, name="api-logout"),
    path("auth/reset-data/", views.reset_application_data, name="api-reset-data"),
    path("auth/me/", views.current_user, name="api-current-user"),
    path("reports/store-summary/", views.store_report_summary, name="store-report-summary"),
    path("stock-movements/record/", views.create_stock_movement, name="record-stock-movement"),
    path("product-availability/", views.product_availability, name="product-availability"),
    path("cash-sessions/open/", views.open_cash_session, name="open-cash-session"),
    path("cash-sessions/<int:pk>/close/", views.close_cash_session, name="close-cash-session"),
    path("", include(router.urls)),
]
