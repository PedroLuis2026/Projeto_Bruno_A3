import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
class Config:
    TESTING = False
    SECRET_KEY = os.getenv("SECRET_KEY")
    LGPD_ENCRYPTION_KEY = os.getenv("LGPD_ENCRYPTION_KEY")
    LGPD_HASH_PEPPER = os.getenv("LGPD_HASH_PEPPER")
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URI")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=30)
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE")
    RATELIMIT_DEFAULT = "200 per day;50 per hour"
    MAIL_SERVER = os.getenv("MAIL_SERVER")
    MAIL_PORT = 587
    MAIL_USE_TLS = True
    MAIL_USE_SSL = False
    MAIL_DEFAULT_SENDER = os.getenv("MAIL_DEFAULT_SENDER")
    UPLOAD_FOLDER = os.getenv("UPLOAD_FOLDER")
    MAX_CONTENT_LENGTH = 10 * 1024 * 1024  # 10 MB


class ProductionConfig(Config):
    pass


class DevelopmentConfig(Config):
    TESTING = False
    SECRET_KEY = "dev-secret-key-prontuario-local-32bytes"
    LGPD_ENCRYPTION_KEY = "dev-lgpd-key-trocar-em-producao"
    LGPD_HASH_PEPPER = "dev-lgpd-pepper-trocar-em-producao"
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URI")
    JWT_SECRET_KEY = "dev-jwt-secret-key-prontuario-local-32b"
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=30)
    RATELIMIT_STORAGE_URI = "memory://"
    RATELIMIT_DEFAULT = "200 per day;50 per hour"
    MAIL_SERVER = "localhost"
    MAIL_PORT = 8025
    MAIL_USE_TLS = False
    MAIL_USE_SSL = False
    MAIL_DEFAULT_SENDER = "noreply@prontuario.local"
    UPLOAD_FOLDER = str(BASE_DIR / os.getenv("UPLOAD_FOLDER", "uploads"))
    MAX_CONTENT_LENGTH = 10 * 1024 * 1024  # 10 MB

    # comando para inicializar servidor para emails de modo local no terminal
    # aiosmtpd -n -l localhost:8025
