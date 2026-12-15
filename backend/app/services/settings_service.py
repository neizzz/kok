from datetime import datetime, timezone
from typing import Any

from app.config import get_config
from app.models.settings import RuntimeSettings, SettingsUpdate

SETTINGS_DOC_ID = "default"


async def get_runtime_settings(db: Any) -> RuntimeSettings:
    cfg = get_config()
    doc = await db["settings"].find_one({"_id": SETTINGS_DOC_ID}) or {}
    return RuntimeSettings(
        n8n_base_url=(doc.get("n8n_base_url") or cfg.n8n_base_url).rstrip("/"),
        n8n_public_url=(doc.get("n8n_public_url") or cfg.n8n_public_url).rstrip("/"),
        n8n_api_key=doc.get("n8n_api_key") if doc.get("n8n_api_key") is not None else cfg.n8n_api_key,
        webhook_secret=doc.get("webhook_secret") or cfg.webhook_secret,
        callback_base_url=(doc.get("callback_base_url") or cfg.callback_base_url).rstrip("/"),
        updated_at=doc.get("updated_at"),
    )


async def update_runtime_settings(db: Any, payload: SettingsUpdate) -> RuntimeSettings:
    current = await get_runtime_settings(db)
    updates: dict[str, Any] = {
        "n8n_base_url": (payload.n8n_base_url or current.n8n_base_url).rstrip("/"),
        "n8n_public_url": (payload.n8n_public_url or current.n8n_public_url).rstrip("/"),
        "n8n_api_key": payload.n8n_api_key if payload.n8n_api_key is not None else current.n8n_api_key,
        "webhook_secret": payload.webhook_secret or current.webhook_secret,
        "callback_base_url": (payload.callback_base_url or current.callback_base_url).rstrip("/"),
        "updated_at": datetime.now(timezone.utc),
    }
    await db["settings"].update_one(
        {"_id": SETTINGS_DOC_ID},
        {"$set": updates},
        upsert=True,
    )
    return RuntimeSettings(**updates)
