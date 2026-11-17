from django.apps import AppConfig


class StockManagerConfig(AppConfig):
    default_auto_field = "stockmanager.fields.UnsignedBigAutoField"
    name = "stockmanager"
