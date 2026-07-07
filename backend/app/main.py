"""Aplicação FastAPI: monta routers REST, o canal WebSocket e o stream SSE."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import websocket as ws_module
from .config import settings
from .database import init_db
from .routers import admin, auth, partidas, placar
from .seed import seed_if_empty


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await seed_if_empty()
    yield


app = FastAPI(title="RoboCup ACEX1 — Arbitragem", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(partidas.router)
app.include_router(placar.router)
ws_module.register(app)


@app.get("/api/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok"}
