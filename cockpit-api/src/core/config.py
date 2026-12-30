from os import getenv
from typing import Literal, cast

from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    POSTGRES_USER: str
    POSTGRES_PASSWORD: str
    POSTGRES_DB: str
    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5432

    # JWT Settings
    JWT_SECRET_KEY: str = "your-secret-key-here-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_HOURS: int = 24
    JWT_REFRESH_EXPIRE_DAYS: int = 30  # Refresh token expires in 30 days

    # Token Management Settings
    TOKEN_CLEANUP_ENABLED: bool = True
    TOKEN_CLEANUP_INTERVAL_HOURS: int = 24
    TOKEN_CLEANUP_RETENTION_DAYS: int = 7
    TOKEN_CLEANUP_BATCH_SIZE: int = 1000
    TOKEN_CLEANUP_SCHEDULE: str = "0 2 * * *"  # Daily at 2 AM UTC

    # Password Hashing Settings
    BCRYPT_ROUNDS: int = 12

    # Cookie Settings
    COOKIE_DOMAIN: str = "localhost"  # Will be overridden by environment
    COOKIE_SECURE: bool = False  # Will be overridden by environment
    COOKIE_HTTPONLY: bool = True
    COOKIE_SAMESITE: Literal["strict", "lax", "none"] = "strict"
    ACCESS_TOKEN_COOKIE_MAX_AGE: int = 1800  # 30 minutes
    REFRESH_TOKEN_COOKIE_MAX_AGE: int = 604800  # 7 days

    # Redis Store Settings
    REDIS_STORE_URL: str = "redis://cockpit_redis:6379"

    # OAuth Settings
    OAUTH_AUTH_CODE_EXPIRE_MINUTES: int = 10
    OAUTH_ACCESS_TOKEN_EXPIRE_HOURS: int = 1
    OAUTH_REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    OAUTH_SERVER_URL: str = "http://localhost:8000"
    # Comma-separated hosts allowed as https redirect URIs at client registration.
    # Loopback (localhost, 127.0.0.1) over http is always allowed.
    OAUTH_ALLOWED_REDIRECT_HOSTS: str = "claude.ai,claude.com"

    # Reverse proxies whose X-Forwarded-For / X-Real-IP headers are trusted (IPs or CIDRs).
    # Defaults: loopback and Docker/private ranges the Cloudflare tunnel connects from.
    TRUSTED_PROXIES: list[str] = [
        "127.0.0.0/8",
        "::1/128",
        "10.0.0.0/8",
        "172.16.0.0/12",
        "192.168.0.0/16",
        "fc00::/7",
    ]

    # Outgoing mail (magic links). With SMTP_HOST empty, production has no mail and development logs the email.
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = ""  # sender, e.g. login@parda.me
    # Base URL of the Login App, used in emailed links. Empty: https://login.parda.me in production, else localhost.
    LOGIN_APP_URL: str = ""

    # CV company search (MCP search_company tool)
    SERPER_API_KEY: str = ""

    # Langfuse: one trace per MCP tool call. Without both keys tracing is off and only the log line is written.
    # An empty host means the SDK's default, the EU cloud (https://cloud.langfuse.com).
    LANGFUSE_PUBLIC_KEY: str = ""
    LANGFUSE_SECRET_KEY: str = ""
    LANGFUSE_HOST: str = ""

    # Metrics and traces: pushed over OTLP/HTTP to Alloy, e.g. http://alloy:4318. Empty means nothing is exported.
    OTEL_EXPORTER_OTLP_ENDPOINT: str = ""

    # Vikunja (TwoDo) Settings
    VIKUNJA_BASE_URL: str = "http://localhost:3456/api/v1"
    VIKUNJA_USERNAME: str = ""
    VIKUNJA_PASSWORD: str = ""

    # Actual Budget (actual-http-api) Settings
    ACTUAL_HTTP_API_URL: str = "http://localhost:5007"
    ACTUAL_HTTP_API_KEY: str = ""
    ACTUAL_BUDGET_SYNC_ID: str = ""

    # Brain Settings
    BRAIN_NOTES_PATH: str = "/data/notes"
    BRAIN_GIT_REMOTE: str = ""

    # Meeple Narrator recordings (outside the container: a bind mount, in the backup)
    MEEPLE_RECORDINGS_PATH: str = "/data/recordings"

    # VAPID Settings (Web Push notifications)
    VAPID_PRIVATE_KEY: str = ""
    VAPID_PUBLIC_KEY: str = ""
    VAPID_CONTACT: str = "mailto:admin@parda.me"

    # Dashboard Tile URLs by Tile key. Defaults are dev URLs; prod sets the whole map as
    # JSON in the TILE_URLS env var (see deployment-scripts/deploy-api.sh).
    TILE_URLS: dict[str, str] = {
        "syncthing": "http://localhost:8384/",
        "twodo": "https://twodo.parda.me",
        "actual-budget": "https://budget.parda.me",
        "cv": "http://localhost:4204",
        "redis-store": "http://localhost:4205",
        "habits": "http://localhost:4208",
        "meeple": "http://localhost:4209",
        "year-goals": "http://localhost:4210",
        "storybook": "https://storybook.parda.me",
    }

    # Environment Detection
    ENVIRONMENT: str = "development"  # production, development, test

    # CORS Settings
    CORS_ORIGINS: list[AnyHttpUrl] | list[str] | str = []
    CORS_ALLOW_CREDENTIALS: bool = True
    CORS_ALLOW_METHODS: list[str] = ["*"]
    CORS_ALLOW_HEADERS: list[str] = ["*"]

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: str | list[str]) -> list[str] | str:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",")]
        elif isinstance(v, (list, str)):
            return v
        raise ValueError(v)

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"

    @property
    def SQLALCHEMY_DATABASE_URI(self) -> str:
        return f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"


DB_USER = getenv("DB_USER", "postgres")
DB_PASSWORD = getenv("DB_PASSWORD", "secure_dev_password")
DB_HOST = getenv("DB_HOST", "db")  # Use 'db' as default for Docker
DB_NAME = getenv("DB_NAME", "dockert")
DB_PORT = int(getenv("DB_PORT", "5432"))

# JWT settings from environment
JWT_SECRET_KEY = getenv("JWT_SECRET_KEY", "your-secret-key-here-change-in-production")
JWT_ALGORITHM = getenv("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_HOURS = int(getenv("JWT_EXPIRE_HOURS", "24"))
BCRYPT_ROUNDS = int(getenv("BCRYPT_ROUNDS", "12"))

# Cookie settings from environment
COOKIE_DOMAIN = getenv("COOKIE_DOMAIN", "localhost")
COOKIE_SECURE = getenv("COOKIE_SECURE", "false").lower() == "true"
COOKIE_SAMESITE_STR = getenv("COOKIE_SAMESITE", "strict")
ENVIRONMENT = getenv("ENVIRONMENT", "development")

# Validate and cast COOKIE_SAMESITE value
if COOKIE_SAMESITE_STR in ["strict", "lax", "none"]:
    COOKIE_SAMESITE = cast(Literal["strict", "lax", "none"], COOKIE_SAMESITE_STR)
else:
    COOKIE_SAMESITE = "strict"

# CORS settings from environment
CORS_ORIGINS_STR = getenv("CORS_ORIGINS", "http://localhost:*")
CORS_ORIGINS = CORS_ORIGINS_STR.split(",")

REDIS_STORE_URL = getenv("REDIS_STORE_URL", "redis://cockpit_redis:6379")
OAUTH_AUTH_CODE_EXPIRE_MINUTES = int(getenv("OAUTH_AUTH_CODE_EXPIRE_MINUTES", "10"))
OAUTH_ACCESS_TOKEN_EXPIRE_HOURS = int(getenv("OAUTH_ACCESS_TOKEN_EXPIRE_HOURS", "1"))
OAUTH_REFRESH_TOKEN_EXPIRE_DAYS = int(getenv("OAUTH_REFRESH_TOKEN_EXPIRE_DAYS", "30"))
OAUTH_SERVER_URL = getenv("OAUTH_SERVER_URL", "http://localhost:8000")
SERPER_API_KEY = getenv("SERPER_API_KEY", "")

VIKUNJA_BASE_URL = getenv("VIKUNJA_BASE_URL", "http://localhost:3456/api/v1")
VIKUNJA_USERNAME = getenv("VIKUNJA_USERNAME", "")
VIKUNJA_PASSWORD = getenv("VIKUNJA_PASSWORD", "")

ACTUAL_HTTP_API_URL = getenv("ACTUAL_HTTP_API_URL", "http://localhost:5007")
ACTUAL_HTTP_API_KEY = getenv("ACTUAL_HTTP_API_KEY", "")
ACTUAL_BUDGET_SYNC_ID = getenv("ACTUAL_BUDGET_SYNC_ID", "")

BRAIN_NOTES_PATH = getenv("BRAIN_NOTES_PATH", "/data/notes")
BRAIN_GIT_REMOTE = getenv("BRAIN_GIT_REMOTE", "")

MEEPLE_RECORDINGS_PATH = getenv("MEEPLE_RECORDINGS_PATH", "/data/recordings")

settings = Settings(
    POSTGRES_USER=DB_USER,
    POSTGRES_PASSWORD=DB_PASSWORD,
    POSTGRES_DB=DB_NAME,
    POSTGRES_HOST=DB_HOST,
    POSTGRES_PORT=DB_PORT,
    JWT_SECRET_KEY=JWT_SECRET_KEY,
    JWT_ALGORITHM=JWT_ALGORITHM,
    JWT_EXPIRE_HOURS=JWT_EXPIRE_HOURS,
    BCRYPT_ROUNDS=BCRYPT_ROUNDS,
    CORS_ORIGINS=CORS_ORIGINS,
    COOKIE_DOMAIN=COOKIE_DOMAIN,
    COOKIE_SECURE=COOKIE_SECURE,
    COOKIE_SAMESITE=COOKIE_SAMESITE,
    ENVIRONMENT=ENVIRONMENT,
    REDIS_STORE_URL=REDIS_STORE_URL,
    OAUTH_AUTH_CODE_EXPIRE_MINUTES=OAUTH_AUTH_CODE_EXPIRE_MINUTES,
    OAUTH_ACCESS_TOKEN_EXPIRE_HOURS=OAUTH_ACCESS_TOKEN_EXPIRE_HOURS,
    OAUTH_REFRESH_TOKEN_EXPIRE_DAYS=OAUTH_REFRESH_TOKEN_EXPIRE_DAYS,
    OAUTH_SERVER_URL=OAUTH_SERVER_URL,
    SERPER_API_KEY=SERPER_API_KEY,
    VIKUNJA_BASE_URL=VIKUNJA_BASE_URL,
    VIKUNJA_USERNAME=VIKUNJA_USERNAME,
    VIKUNJA_PASSWORD=VIKUNJA_PASSWORD,
    ACTUAL_HTTP_API_URL=ACTUAL_HTTP_API_URL,
    ACTUAL_HTTP_API_KEY=ACTUAL_HTTP_API_KEY,
    ACTUAL_BUDGET_SYNC_ID=ACTUAL_BUDGET_SYNC_ID,
    BRAIN_NOTES_PATH=BRAIN_NOTES_PATH,
    BRAIN_GIT_REMOTE=BRAIN_GIT_REMOTE,
    MEEPLE_RECORDINGS_PATH=MEEPLE_RECORDINGS_PATH,
)
