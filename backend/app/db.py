from typing import Any
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.config import get_config


class DatabaseManager:
    client: AsyncIOMotorClient | None = None
    db: Any = None

    async def connect(self) -> None:
        cfg = get_config()
        self.client = AsyncIOMotorClient(cfg.mongodb_uri)
        self.db = self.client[cfg.mongodb_db]
        await ensure_indexes(self.db)

    async def close(self) -> None:
        if self.client is not None:
            self.client.close()
            self.client = None
            self.db = None


db_manager = DatabaseManager()


async def ensure_indexes(db: Any) -> None:
    await db["blueprints"].create_index("slug", unique=True)
    await db["jobs"].create_index([("created_at", -1)])
    await db["jobs"].create_index("status")
    await db["jobs"].create_index("blueprint_id")
    await db["jobs"].create_index("parent_job_id")
    await db["checkpoints"].create_index([("job_id", 1), ("version", -1)])


async def get_db() -> Any:
    if db_manager.db is None:
        await db_manager.connect()
    return db_manager.db
