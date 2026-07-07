"""Engine async (SQLAlchemy 2.0) + sessão + criação de tabelas."""
from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from .config import settings


class Base(DeclarativeBase):
    pass


engine = create_async_engine(settings.DATABASE_URL, future=True)
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def init_db() -> None:
    # Importa os models para registrá-los no metadata antes de create_all.
    from . import models  # noqa: F401

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Migração leve p/ bancos SQLite já existentes (sem Alembic neste MVP):
        # garante a coluna nova sem recriar o banco / perder partidas.
        if conn.dialect.name == "sqlite":
            cols = await conn.exec_driver_sql(
                "PRAGMA table_info(eventos_pontuacao)"
            )
            existentes = {row[1] for row in cols}
            if "estorna_evento_id" not in existentes:
                await conn.exec_driver_sql(
                    "ALTER TABLE eventos_pontuacao ADD COLUMN estorna_evento_id INTEGER"
                )


async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session
