"""Configuração central do backend (lida via variáveis de ambiente).

Mantém os valores ajustáveis do regulamento num único lugar para facilitar a
troca de SQLite->PostgreSQL e fakeredis->Redis real sem mexer no código.
"""
import os


def _int(env: str, default: int) -> int:
    try:
        return int(os.getenv(env, str(default)))
    except ValueError:
        return default


class Settings:
    # Banco: SQLite async por padrão (MVP). Troque por postgresql+asyncpg://... em produção.
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./acex1.db")

    # Autenticação two-step
    SECRET_KEY: str = os.getenv("SECRET_KEY", "dev-secret-troque-em-producao")
    TICKET_TTL_SECONDS: int = _int("TICKET_TTL_SECONDS", 60 * 30)

    # Regras de pontuação ajustáveis
    PENALIDADE_VALOR: int = _int("PENALIDADE_VALOR", -10)

    # Cronômetro da partida (regulamento: 6 minutos; alerta aos 3m30s)
    DURACAO_PARTIDA_MS: int = _int("DURACAO_PARTIDA_MS", 6 * 60 * 1000)
    ALERTA_ROBO1_MS: int = _int("ALERTA_ROBO1_MS", 3 * 60 * 1000 + 30 * 1000)

    # Seed
    NUM_EQUIPES_SEED: int = _int("NUM_EQUIPES_SEED", 17)

    # Pub/Sub: fakeredis (in-process) por padrão; Redis real via env
    USE_REAL_REDIS: bool = os.getenv("USE_REAL_REDIS", "false").lower() == "true"
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")

    # CORS para o frontend Vite
    CORS_ORIGINS: list[str] = os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")


settings = Settings()
