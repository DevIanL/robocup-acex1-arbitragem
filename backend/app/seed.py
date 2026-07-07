"""Seed inicial: fases padrão + 17 equipes para a fase classificatória."""
from sqlalchemy import func, select

from .config import settings
from .database import SessionLocal
from .enums import StatusPartida
from .models import Equipe, Fase, Partida

FASES_PADRAO = ["Classificatória", "Semifinal", "Final"]


async def seed_if_empty() -> None:
    async with SessionLocal() as session:
        # Fases padrão (chaveamento inicial).
        total_fases = await session.scalar(select(func.count(Fase.id)))
        if not total_fases:
            for ordem, nome in enumerate(FASES_PADRAO, start=1):
                session.add(Fase(nome=nome, ordem=ordem))
            await session.commit()

        # Equipes + partidas classificatórias.
        total = await session.scalar(select(func.count(Equipe.id)))
        if total and total > 0:
            return

        for i in range(1, settings.NUM_EQUIPES_SEED + 1):
            equipe = Equipe(
                nome=f"Equipe {i:02d}",
                membros=[f"Piloto A{i:02d}", f"Piloto B{i:02d}"],
            )
            session.add(equipe)
            await session.flush()  # garante equipe.id
            session.add(
                Partida(
                    equipe_id=equipe.id,
                    fase="Classificatória",
                    status=StatusPartida.AGENDADA,
                )
            )
        await session.commit()
