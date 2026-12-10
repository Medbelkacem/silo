import os
from functools import lru_cache

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="SILO_", extra="ignore")

    # SILO_DATABASE_URL locally; DATABASE_URL when the database is provisioned by the hosting platform (Neon).
    database_url: str = Field(
        default="postgresql+psycopg://silo:silo@localhost:5477/silo",
        validation_alias=AliasChoices("SILO_DATABASE_URL", "DATABASE_URL"),
    )
    jwt_secret: str = "change-me-in-production-please-32-bytes-min"
    code_secret: str = "change-me-too-delivery-code-hmac-secret-32b"
    access_minutes: int = 30
    refresh_days: int = 30
    cookie_secure: bool = False
    web_origin: str = "http://localhost:3001"
    login_max_attempts: int = 8  # per email+ip per 15 min
    admin_emails: str = ""
    sms_provider: str = "console"  # comma separated; these accounts get the admin flag at registration


    @field_validator("web_origin")
    @classmethod
    def _vercel_origin(cls, v: str) -> str:
        # On Vercel, fall back to the production domain the platform exposes at runtime.
        prod = os.environ.get("VERCEL_PROJECT_PRODUCTION_URL")
        if prod and v == "http://localhost:3001" and "SILO_WEB_ORIGIN" not in os.environ:
            return f"https://{prod}"
        return v

    @field_validator("database_url")
    @classmethod
    def _psycopg_driver(cls, v: str) -> str:
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v


@lru_cache
def settings() -> Settings:
    return Settings()
