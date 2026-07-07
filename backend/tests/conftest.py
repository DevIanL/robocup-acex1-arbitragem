"""Fixtures de teste. Usa um SQLite isolado para não tocar o banco de dev."""
import os
import pathlib

# Precisa ser definido ANTES de importar qualquer módulo do app (config lê no import).
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./test_acex1.db")

# Banco de integração limpo a cada execução.
_db_file = pathlib.Path("test_acex1.db")
if _db_file.exists():
    _db_file.unlink()

import pytest_asyncio  # noqa: E402
from sqlalchemy.ext.asyncio import (  # noqa: E402
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.database import Base  # noqa: E402
from app import models  # noqa: E402,F401  (registra os models no metadata)


@pytest_asyncio.fixture
async def session() -> AsyncSession:
    """Sessão contra um SQLite in-memory isolado por teste (unit)."""
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with maker() as s:
        yield s
    await engine.dispose()
