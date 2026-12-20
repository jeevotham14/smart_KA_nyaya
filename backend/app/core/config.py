from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Smart Karnataka Nyaya API"
    api_prefix: str = "/api"
    database_url: str = "sqlite:///./smart_nyaya.db"
    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:8000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:8000",
        "https://smart-ka-nyaya.onrender.com",
        "https://smart_ka_nyaya.onrender.com",
    ]


    # AI Providers
    ai_provider: str = "mock"
    ai_model: str = "mock-legal-assistant"
    embedding_model: str = "mock-embedding"
    gemini_api_key: str | None = None
    groq_api_key: str | None = None
    openrouter_api_key: str | None = None
    groq_model: str = "openai/gpt-oss-120b"
    gemini_model: str = "gemini-3.5-flash"
    openrouter_fallback_model: str = "recursive/flint-v1.0:free"

    # Third-party Services
    web3forms_access_key: str | None = None

    # Legacy / other integrations
    openai_api_key: str | None = None
    indian_kanoon_api_key: str | None = None
    maps_api_key: str | None = None
    sms_api_key: str | None = None
    sarvam_api_key: str | None = None

    # Legal Aid
    legal_aid_income_limit: int = 300000  # Karnataka DLSA threshold — update periodically

    # Document Storage (Phase P)
    document_storage_backend: str = "local"
    document_storage_path: str = "private_uploads"
    max_document_size_mb: int = 10

    # Operational Configurations
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    MAX_REQUEST_TEXT_CHARS: int = 200000
    ENABLE_AUDIT: bool = True
    BLOCKCHAIN_MODE: str = "LOCAL_SIMULATION"
    
    # Immutable Model Governance Settings
    @property
    def MODEL_VERSION(self) -> str:
        return "ildc_clean_v1_final_baseline"
        
    @property
    def LOWER_THRESHOLD(self) -> float:
        return 0.30
        
    @property
    def UPPER_THRESHOLD(self) -> float:
        return 0.70

    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env", str(Path(__file__).resolve().parent.parent.parent / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: Any) -> list[str]:
        if isinstance(value, str):
            # Handle JSON array format: ["a","b"]
            if value.strip().startswith("["):
                import json
                return json.loads(value)
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.ENVIRONMENT.lower() == "production" and (
            not self.jwt_secret or self.jwt_secret == "change-me-in-production"
        ):
            raise ValueError("JWT_SECRET must be set to a strong secret when ENVIRONMENT=production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
