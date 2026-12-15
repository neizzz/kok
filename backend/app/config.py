from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class AppConfig(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    mongodb_uri: str = "mongodb://localhost:24400"
    mongodb_db: str = "kok_content"

    n8n_base_url: str = "http://localhost:24300"
    n8n_public_url: str = "http://localhost:24300"
    n8n_api_key: str = ""

    webhook_secret: str = "kok-dev-secret-change-me"
    callback_base_url: str = "http://localhost:24200"
    cors_origins: str = "http://localhost:24100,http://127.0.0.1:24100"

    n8n_templates_dir: str = str(
        Path(__file__).resolve().parents[2] / "n8n" / "templates"
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_config() -> AppConfig:
    return AppConfig()
