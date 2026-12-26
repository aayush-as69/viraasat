"""Settings. Every secret comes from the environment; nothing is required for local development."""

from __future__ import annotations

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="VIRAASAT_", env_file=".env", extra="ignore")

    env: str = Field("development", description="development | test | production")
    database_url: str = "postgresql+psycopg://viraasat:viraasat@localhost:5432/viraasat"
    secret_key: str = "dev-only-change-me"
    file_encryption_key: str = ""  # Fernet key for files a family explicitly shares with the server
    storage_dir: str = "var/storage"
    allowed_origins: str = "http://localhost:3000"
    public_base_url: str = "http://localhost:3000"
    cookie_secure: bool = False

    # Sample mode, demo accounts and review bypasses: never allowed in production.
    sample_mode_enabled: bool = True
    demo_users_enabled: bool = False
    test_review_bypass: bool = False

    # Providers (all optional).
    gemini_api_key: str = ""
    gemini_model: str = ""  # set explicitly after checking the provider's current model list
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta"
    gnani_api_key: str = ""
    gnani_client_id: str = ""
    gnani_base_url: str = ""
    tesseract_cmd: str = "tesseract"
    ocr_server_enabled: bool = True

    provider_timeout_seconds: float = 20.0
    provider_max_retries: int = 1
    provider_daily_quota_per_user: int = 50
    provider_daily_quota_global: int = 2000
    provider_daily_cost_ceiling_paise: int = 50_000  # ₹500 per day across all users

    max_upload_bytes: int = 10 * 1024 * 1024
    max_pdf_pages: int = 30
    ocr_timeout_seconds: int = 30

    fixed_date: str = ""  # tests and demos only: pin "today" (YYYY-MM-DD)
    session_days: int = 14
    invite_hours: int = 72
    rate_limit_per_minute: int = 120

    # Source monitoring worker.
    monitor_interval_hours: int = 24
    monitor_max_bytes: int = 15 * 1024 * 1024
    monitor_max_redirects: int = 3

    def origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.env == "production"


class UnsafeConfiguration(RuntimeError):
    pass


def check_production_safety(s: Settings) -> None:
    """Production refuses demo settings, default secrets and insecure cookies."""
    if not s.is_production:
        return
    problems = []
    if s.secret_key in ("", "dev-only-change-me") or len(s.secret_key) < 32:
        problems.append("VIRAASAT_SECRET_KEY must be a long random value")
    if s.demo_users_enabled:
        problems.append("VIRAASAT_DEMO_USERS_ENABLED must be false")
    if s.fixed_date:
        problems.append("VIRAASAT_FIXED_DATE must be empty")
    if s.test_review_bypass:
        problems.append("VIRAASAT_TEST_REVIEW_BYPASS must be false")
    if not s.cookie_secure:
        problems.append("VIRAASAT_COOKIE_SECURE must be true")
    if not s.file_encryption_key:
        problems.append("VIRAASAT_FILE_ENCRYPTION_KEY must be set")
    if any(o.startswith("http://") and "localhost" not in o for o in s.origins()):
        problems.append("allowed origins must use https")
    if problems:
        raise UnsafeConfiguration("; ".join(problems))


def today(s: "Settings | None" = None):
    import datetime as dt

    s = s or get_settings()
    return dt.date.fromisoformat(s.fixed_date) if s.fixed_date else dt.date.today()


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    check_production_safety(s)
    return s
