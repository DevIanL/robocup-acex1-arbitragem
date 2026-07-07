"""Endpoints da Organização: equipes, fases (chaveamento) e partidas."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_session
from ..enums import TipoEvento
from ..eventbus import event_bus
from ..models import Equipe, EventoPontuacao, Fase, Partida
from ..scoring import desfazer_ultimo, zerar_partida
from ..schemas import (
    AjusteCreate,
    ChaveamentoGerar,
    EquipeCreate,
    EquipeOut,
    EquipeUpdate,
    EventoOut,
    FaseCreate,
    FaseOut,
    FaseUpdate,
    PartidaCreate,
    PartidaOut,
    PartidaUpdate,
)

router = APIRouter(prefix="/api/admin", tags=["admin"])

# Nome de cada fase eliminatória pelo nº de equipes que entram nela.
_NOME_POR_TAMANHO: dict[int, str] = {
    16: "Oitavas de final",
    8: "Quartas de final",
    4: "Semifinal",
    2: "Final",
}


def _escada_fases(num_equipes: int) -> list[str]:
    """Escada de fases (da maior à Final) — válida por construção.

    Ex.: 16 -> ["Oitavas de final", "Quartas de final", "Semifinal", "Final"].
    """
    if num_equipes not in _NOME_POR_TAMANHO:
        raise HTTPException(
            status_code=422,
            detail="num_equipes deve ser 2, 4, 8 ou 16",
        )
    fases: list[str] = []
    n = num_equipes
    while n >= 2:
        fases.append(_NOME_POR_TAMANHO[n])
        n //= 2
    return fases


# ============ Equipes ============
@router.get("/equipes", response_model=list[EquipeOut])
async def listar_equipes(session: AsyncSession = Depends(get_session)):
    return list(await session.scalars(select(Equipe).order_by(Equipe.id)))


@router.post("/equipes", response_model=EquipeOut, status_code=201)
async def criar_equipe(
    body: EquipeCreate, session: AsyncSession = Depends(get_session)
):
    membros = [m.strip() for m in body.membros if m.strip()]
    equipe = Equipe(nome=body.nome, membros=membros)
    session.add(equipe)
    await session.commit()
    await session.refresh(equipe)
    return equipe


@router.patch("/equipes/{equipe_id}", response_model=EquipeOut)
async def atualizar_equipe(
    equipe_id: int,
    body: EquipeUpdate,
    session: AsyncSession = Depends(get_session),
):
    equipe = await session.get(Equipe, equipe_id)
    if equipe is None:
        raise HTTPException(status_code=404, detail="Equipe não encontrada")
    if body.nome is not None:
        equipe.nome = body.nome
    if body.membros is not None:
        equipe.membros = [m.strip() for m in body.membros if m.strip()]
    await session.commit()
    await session.refresh(equipe)
    return equipe


@router.delete("/equipes/{equipe_id}", status_code=204)
async def excluir_equipe(
    equipe_id: int, session: AsyncSession = Depends(get_session)
):
    equipe = await session.get(Equipe, equipe_id)
    if equipe is None:
        raise HTTPException(status_code=404, detail="Equipe não encontrada")
    await session.delete(equipe)  # cascade remove partidas/eventos
    await session.commit()


@router.delete("/equipes", status_code=204)
async def excluir_todas_equipes(session: AsyncSession = Depends(get_session)):
    """Remove TODAS as equipes (cascade leva partidas/eventos junto)."""
    for equipe in await session.scalars(select(Equipe)):
        await session.delete(equipe)
    await session.commit()


# ============ Fases (chaveamento) ============
@router.get("/fases", response_model=list[FaseOut])
async def listar_fases(session: AsyncSession = Depends(get_session)):
    return list(
        await session.scalars(select(Fase).order_by(Fase.ordem, Fase.id))
    )


@router.post("/fases", response_model=FaseOut, status_code=201)
async def criar_fase(
    body: FaseCreate, session: AsyncSession = Depends(get_session)
):
    existe = await session.scalar(select(Fase).where(Fase.nome == body.nome))
    if existe:
        raise HTTPException(status_code=409, detail="Fase já existe")
    proxima = (await session.scalar(select(func.max(Fase.ordem))) or 0) + 1
    fase = Fase(nome=body.nome, ordem=proxima)
    session.add(fase)
    await session.commit()
    await session.refresh(fase)
    return fase


@router.patch("/fases/{fase_id}", response_model=FaseOut)
async def atualizar_fase(
    fase_id: int,
    body: FaseUpdate,
    session: AsyncSession = Depends(get_session),
):
    fase = await session.get(Fase, fase_id)
    if fase is None:
        raise HTTPException(status_code=404, detail="Fase não encontrada")
    if body.nome is not None:
        fase.nome = body.nome
    if body.ordem is not None:
        fase.ordem = body.ordem
    await session.commit()
    await session.refresh(fase)
    return fase


@router.delete("/fases/{fase_id}", status_code=204)
async def excluir_fase(
    fase_id: int, session: AsyncSession = Depends(get_session)
):
    fase = await session.get(Fase, fase_id)
    if fase is None:
        raise HTTPException(status_code=404, detail="Fase não encontrada")
    await session.delete(fase)
    await session.commit()


@router.post("/chaveamento/gerar", response_model=list[FaseOut], status_code=201)
async def gerar_chaveamento(
    body: ChaveamentoGerar, session: AsyncSession = Depends(get_session)
):
    """Substitui todas as fases pela escada gerada (opcionalmente com Classificatória).

    Garante um chaveamento válido por construção: é impossível ter "Oitavas" sem
    "Quartas". As partidas existentes mantêm o rótulo de fase em texto.
    """
    nomes = _escada_fases(body.num_equipes)
    if body.incluir_classificatoria:
        nomes = ["Classificatória", *nomes]

    # Recria do zero, de forma atômica. O flush garante que os DELETEs ocorram
    # antes dos INSERTs (senão o índice único de `nome` colide).
    for fase in await session.scalars(select(Fase)):
        await session.delete(fase)
    await session.flush()
    novas = [Fase(nome=nome, ordem=i) for i, nome in enumerate(nomes)]
    session.add_all(novas)
    await session.commit()
    for fase in novas:
        await session.refresh(fase)
    return novas


# ============ Partidas / chaveamento ============
@router.post("/partidas", response_model=PartidaOut, status_code=201)
async def criar_partida(
    body: PartidaCreate, session: AsyncSession = Depends(get_session)
):
    equipe = await session.get(Equipe, body.equipe_id)
    if equipe is None:
        raise HTTPException(status_code=404, detail="Equipe não encontrada")
    partida = Partida(equipe_id=body.equipe_id, fase=body.fase)
    session.add(partida)
    await session.commit()
    await session.refresh(partida)
    return partida


@router.patch("/partidas/{partida_id}", response_model=PartidaOut)
async def atualizar_partida(
    partida_id: int,
    body: PartidaUpdate,
    session: AsyncSession = Depends(get_session),
):
    partida = await session.get(Partida, partida_id)
    if partida is None:
        raise HTTPException(status_code=404, detail="Partida não encontrada")
    if body.status is not None:
        partida.status = body.status
    if body.tempo_decorrido_ms is not None:
        partida.tempo_decorrido_ms = body.tempo_decorrido_ms
    if body.fase is not None:
        partida.fase = body.fase
    if body.robo1_ativo is not None:
        partida.robo1_ativo = body.robo1_ativo
    if body.robo2_ativo is not None:
        partida.robo2_ativo = body.robo2_ativo
    await session.commit()
    await session.refresh(partida)
    # Correção da Organização pode mudar pontuação/tempo/status -> atualiza o Telão.
    await event_bus.publish(
        "ranking", {"partida_id": partida.id, "evento": "ADMIN_PATCH"}
    )
    return partida


@router.post(
    "/partidas/{partida_id}/ajuste", response_model=EventoOut, status_code=201
)
async def ajustar_pontos(
    partida_id: int,
    body: AjusteCreate,
    session: AsyncSession = Depends(get_session),
):
    """Ajuste manual de pontos pela Organização (mantém o log imutável).

    Em vez de editar eventos antigos, registra um novo EventoPontuacao do tipo
    AJUSTE com o ``delta`` e o ``motivo``. O ranking soma ``valor_calculado``.
    """
    partida = await session.get(Partida, partida_id)
    if partida is None:
        raise HTTPException(status_code=404, detail="Partida não encontrada")
    evento = EventoPontuacao(
        partida_id=partida.id,
        juiz_id="organizacao",
        tipo_evento=TipoEvento.AJUSTE,
        valor_calculado=body.delta,
        objeto_depositado=False,
        robo_alvo=None,
        motivo=body.motivo.strip() or None,
    )
    session.add(evento)
    await session.commit()
    await session.refresh(evento)
    await event_bus.publish(
        "ranking", {"partida_id": partida.id, "evento": "AJUSTE"}
    )
    return evento


@router.post(
    "/partidas/{partida_id}/desfazer", response_model=EventoOut | None, status_code=201
)
async def desfazer_ultimo_evento(
    partida_id: int, session: AsyncSession = Depends(get_session)
):
    """Estorna o último evento da partida (correção da Organização).

    Diferente do árbitro, a Organização também pode estornar AJUSTEs
    (``incluir_ajuste=True``). Retorna o ESTORNO criado, ou null se nada a fazer.
    """
    partida = await session.get(Partida, partida_id)
    if partida is None:
        raise HTTPException(status_code=404, detail="Partida não encontrada")
    estorno = await desfazer_ultimo(session, partida, "organizacao", incluir_ajuste=True)
    if estorno is not None:
        await event_bus.publish(
            "ranking", {"partida_id": partida.id, "evento": "ESTORNO"}
        )
    return estorno


@router.post(
    "/partidas/{partida_id}/zerar", response_model=list[EventoOut], status_code=201
)
async def zerar_pontuacao(
    partida_id: int, session: AsyncSession = Depends(get_session)
):
    """Zera a pontuação da partida via estornos (correção da Organização)."""
    partida = await session.get(Partida, partida_id)
    if partida is None:
        raise HTTPException(status_code=404, detail="Partida não encontrada")
    estornos = await zerar_partida(session, partida, "organizacao", incluir_ajuste=True)
    if estornos:
        await event_bus.publish(
            "ranking", {"partida_id": partida.id, "evento": "ESTORNO_ZERAR"}
        )
    return estornos


@router.delete("/partidas/{partida_id}", status_code=204)
async def excluir_partida(
    partida_id: int, session: AsyncSession = Depends(get_session)
):
    partida = await session.get(Partida, partida_id)
    if partida is None:
        raise HTTPException(status_code=404, detail="Partida não encontrada")
    await session.delete(partida)
    await session.commit()


@router.delete("/partidas", status_code=204)
async def excluir_todas_partidas(session: AsyncSession = Depends(get_session)):
    """Remove TODAS as partidas (e seus eventos), preservando as equipes."""
    for partida in await session.scalars(select(Partida)):
        await session.delete(partida)
    await session.commit()


@router.get("/chaveamento", response_model=dict[str, list[PartidaOut]])
async def chaveamento(session: AsyncSession = Depends(get_session)):
    """Partidas agrupadas por fase, na ordem do chaveamento."""
    fases = list(
        await session.scalars(select(Fase).order_by(Fase.ordem, Fase.id))
    )
    partidas = list(
        await session.scalars(select(Partida).order_by(Partida.id))
    )
    agrupado: dict[str, list[Partida]] = {f.nome: [] for f in fases}
    for p in partidas:
        agrupado.setdefault(p.fase, []).append(p)
    return agrupado
