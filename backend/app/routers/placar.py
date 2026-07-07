"""Telão: ranking atual (GET) e stream em tempo real (SSE)."""
import json
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from ..database import SessionLocal
from ..eventbus import event_bus
from ..ranking import calcular_ranking, calcular_vagas

router = APIRouter(prefix="/api/placar", tags=["placar"])


async def _snapshot() -> dict:
    async with SessionLocal() as session:
        ranking = await calcular_ranking(session)
        vagas = await calcular_vagas(session)
    return {
        "ranking": ranking,
        "vagas_classificacao": vagas,
        "atualizado_em": datetime.now(timezone.utc).isoformat(),
    }


@router.get("")
async def placar_atual() -> dict:
    return await _snapshot()


@router.get("/stream")
async def placar_stream() -> StreamingResponse:
    async def gerador():
        # Snapshot inicial para o cliente já abrir com o ranking pronto.
        yield f"data: {json.dumps(await _snapshot(), default=str)}\n\n"
        async for _ in event_bus.subscribe("ranking"):
            yield f"data: {json.dumps(await _snapshot(), default=str)}\n\n"

    return StreamingResponse(
        gerador(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
