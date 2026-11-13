import os
from datetime import timedelta

class Config: 
    TESTING= False
    SECRET_KEY= os.getenv("SECRET_KEY")
    SQLALCHEMY_DATABASE_URI= os.getenv("DATABASE_URI")
    JWT_SECRET_KEY= os.getenv("JWT_SECRET_KEY")
    JWT_ACCESS_TOKEN_EXPIRES= timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES= timedelta(days=30)
    RATELIMIT_STORAGE_URI= os.getenv("RATELIMIT_STORAGE")
    RATELIMIT_DEFAULT= "200 per day", "50 per hour"

class ProductionConfig(Config):
    pass

class DevelopmentConfig(Config):
    TESTING= False
    SECRET_KEY= "dev"
    SQLALCHEMY_DATABASE_URI= os.getenv("DATABASE_URI")
    JWT_SECRET_KEY= "dev"
    JWT_ACCESS_TOKEN_EXPIRES= timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES= timedelta(days=30)
    RATELIMIT_STORAGE_URI= "memory://"
    RATELIMIT_DEFAULT= "200 per day", "50 per hour"

