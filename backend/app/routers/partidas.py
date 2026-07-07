"""Consulta de partidas e do log de eventos."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ..database import get_session
from ..models import EventoPontuacao, Partida
from ..schemas import EventoOut, PartidaDetalhe, PartidaOut

router = APIRouter(prefix="/api/partidas", tags=["partidas"])


@router.get("", response_model=list[PartidaDetalhe])
async def listar_partidas(session: AsyncSession = Depends(get_session)):
    partidas = list(
        await session.scalars(
            select(Partida).options(selectinload(Partida.equipe)).order_by(Partida.id)
        )
    )
    return [
        PartidaDetalhe(
            id=p.id,
            equipe_id=p.equipe_id,
            equipe_nome=p.equipe.nome if p.equipe else "—",
            fase=p.fase,
            status=p.status,
            tempo_decorrido_ms=p.tempo_decorrido_ms,
            robo1_ativo=p.robo1_ativo,
            robo2_ativo=p.robo2_ativo,
        )
        for p in partidas
    ]


@router.get("/{partida_id}", response_model=PartidaOut)
async def obter_partida(
    partida_id: int, session: AsyncSession = Depends(get_session)
):
    partida = await session.get(Partida, partida_id)
    if partida is None:
        raise HTTPException(status_code=404, detail="Partida não encontrada")
    return partida


@router.get("/{partida_id}/eventos", response_model=list[EventoOut])
async def eventos_da_partida(
    partida_id: int, session: AsyncSession = Depends(get_session)
):
    return list(
        await session.scalars(
            select(EventoPontuacao)
            .where(EventoPontuacao.partida_id == partida_id)
            .order_by(EventoPontuacao.id)
        )
    )
