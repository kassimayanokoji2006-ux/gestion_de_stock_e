from django.db import models


class UnsignedBigAutoField(models.BigAutoField):
    def db_type(self, connection):
        if connection.vendor == "mysql":
            return "bigint UNSIGNED AUTO_INCREMENT"
        return super().db_type(connection)

    def rel_db_type(self, connection):
        if connection.vendor == "mysql":
            return "bigint UNSIGNED"
        return super().rel_db_type(connection)


class UnsignedTinyIntegerField(models.PositiveSmallIntegerField):
    def db_type(self, connection):
        if connection.vendor == "mysql":
            return "tinyint UNSIGNED"
        return super().db_type(connection)


class VarBinaryField(models.BinaryField):
    def db_type(self, connection):
        if connection.vendor == "mysql":
            return f"varbinary({self.max_length})"
        return super().db_type(connection)


class CurrentTimestampDateTimeField(models.DateTimeField):
    def __init__(self, *args, **kwargs):
        kwargs.setdefault("auto_now_add", True)
        super().__init__(*args, **kwargs)

    def db_type(self, connection):
        if connection.vendor == "mysql":
            return "datetime(6) DEFAULT CURRENT_TIMESTAMP(6)"
        return super().db_type(connection)


class AutoUpdatedTimestampDateTimeField(models.DateTimeField):
    def __init__(self, *args, **kwargs):
        kwargs.setdefault("auto_now", True)
        super().__init__(*args, **kwargs)

    def db_type(self, connection):
        if connection.vendor == "mysql":
            return "datetime(6) DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)"
        return super().db_type(connection)
