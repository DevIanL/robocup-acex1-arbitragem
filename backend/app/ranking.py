"""Motor de ranking baseado na MELHOR rodada de cada equipe.

Critérios de desempate (REQUIREMENTS.md):
  1º Maior pontuação em uma única rodada (partida)
  2º Menor tempo registrado
  3º Maior quantidade de objetos depositados

Partidas DESCLASSIFICADAS contam como 0 ponto.
"""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from .enums import StatusPartida
from .models import Equipe, Fase, Partida

# Tamanho (nº de equipes que entram) de cada fase eliminatória. Espelha
# ``_NOME_POR_TAMANHO`` em ``routers/admin.py`` — manter os dois em sincronia.
TAMANHO_POR_NOME: dict[str, int] = {
    "Oitavas de final": 16,
    "Quartas de final": 8,
    "Semifinal": 4,
    "Final": 2,
}


def _e_melhor_rodada(candidata: dict, atual: dict) -> bool:
    """A rodada `candidata` é melhor que `atual` (mesma ordem de desempate)?"""
    if candidata["melhor_pontuacao"] != atual["melhor_pontuacao"]:
        return candidata["melhor_pontuacao"] > atual["melhor_pontuacao"]
    if candidata["tempo_ms"] != atual["tempo_ms"]:
        return candidata["tempo_ms"] < atual["tempo_ms"]
    return candidata["objetos"] > atual["objetos"]


def _resumo_partida(p: Partida) -> dict:
    # Pontos: o ESTORNO entra com valor negativo, então a soma já se anula com o
    # evento original. Objetos: ignoramos os eventos estornados (referenciados
    # por algum ESTORNO em ``estorna_evento_id``).
    revertidos = {
        e.estorna_evento_id for e in p.eventos if e.estorna_evento_id is not None
    }
    if p.status == StatusPartida.DESCLASSIFICADA:
        pontuacao = 0
    else:
        pontuacao = sum(e.valor_calculado for e in p.eventos)
    objetos = sum(
        1 for e in p.eventos if e.objeto_depositado and e.id not in revertidos
    )
    return {
        "melhor_pontuacao": pontuacao,
        "tempo_ms": p.tempo_decorrido_ms,
        "objetos": objetos,
        "partida_id": p.id,
    }


async def calcular_ranking(session: AsyncSession) -> list[dict]:
    equipes = list(
        await session.scalars(
            select(Equipe)
            .options(selectinload(Equipe.partidas).selectinload(Partida.eventos))
            .order_by(Equipe.id)
        )
    )

    linhas: list[dict] = []
    for eq in equipes:
        melhor: dict | None = None
        for p in eq.partidas:
            resumo = _resumo_partida(p)
            if melhor is None or _e_melhor_rodada(resumo, melhor):
                melhor = resumo
        if melhor is None:  # equipe ainda sem partidas
            melhor = {
                "melhor_pontuacao": 0,
                "tempo_ms": 0,
                "objetos": 0,
                "partida_id": None,
            }
        # "AO VIVO": a equipe tem alguma partida em andamento (na arena agora).
        em_andamento = any(
            p.status == StatusPartida.EM_ANDAMENTO for p in eq.partidas
        )
        linhas.append(
            {
                "equipe_id": eq.id,
                "equipe_nome": eq.nome,
                "em_andamento": em_andamento,
                **melhor,
            }
        )

    # Ordenação final: pontos desc, tempo asc, objetos desc.
    linhas.sort(
        key=lambda l: (-l["melhor_pontuacao"], l["tempo_ms"], -l["objetos"])
    )
    for posicao, linha in enumerate(linhas, start=1):
        linha["posicao"] = posicao
    return linhas


async def calcular_vagas(session: AsyncSession) -> int:
    """Quantas equipes se classificam, derivado do chaveamento cadastrado.

    É o tamanho da MAIOR fase eliminatória presente (a porta de entrada do
    mata-mata): ex. existe "Oitavas de final" -> top 16; só "Final" -> top 2.
    Retorna 0 quando não há fase eliminatória (ex.: só "Classificatória"),
    caso em que o telão não desenha zona de corte.
    """
    fases = await session.scalars(select(Fase))
    tamanhos = [TAMANHO_POR_NOME[f.nome] for f in fases if f.nome in TAMANHO_POR_NOME]
    return max(tamanhos) if tamanhos else 0
