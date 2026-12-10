from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="SILO_", extra="ignore")

    database_url: str = "postgresql+psycopg://silo:silo@localhost:5477/silo"
    jwt_secret: str = "change-me-in-production-please-32-bytes-min"
    code_secret: str = "change-me-too-delivery-code-hmac-secret-32b"
    access_minutes: int = 30
    refresh_days: int = 30
    cookie_secure: bool = False
    web_origin: str = "http://localhost:3001"
    login_max_attempts: int = 8  # per email+ip per 15 min
    admin_emails: str = ""
    sms_provider: str = "console"  # comma separated; these accounts get the admin flag at registration


@lru_cache
def settings() -> Settings:
    return Settings()
