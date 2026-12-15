from typing import Any
from fastapi import Depends

from app.db import get_db
from app.models.settings import RuntimeSettings
from app.services.n8n_client import N8nClient
from app.services.settings_service import get_runtime_settings


async def get_settings_dep(db: Any = Depends(get_db)) -> RuntimeSettings:
    return await get_runtime_settings(db)


async def get_n8n_client(
    settings: RuntimeSettings = Depends(get_settings_dep),
) -> N8nClient:
    return N8nClient(settings=settings)
