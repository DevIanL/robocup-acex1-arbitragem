"""Motor de regras de pontuação.

Regra anti-fraude: o frontend envia apenas o TIPO do evento; aqui o servidor
atribui o ``valor_calculado`` segundo o regulamento oficial.
"""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .config import settings
from .enums import StatusPartida, TipoEvento
from .models import EventoPontuacao, Partida
from .schemas import WSEvento

# Tabela de pontos fixos (REQUIREMENTS.md). PENALIDADE é configurável.
TABELA_PONTOS: dict[TipoEvento, int] = {
    TipoEvento.BOLA_LARANJA: 10,
    TipoEvento.BOLA_PRATA: 20,
    TipoEvento.BOLA_VERMELHA: 30,
    TipoEvento.CUBO_AZUL: 80,
    TipoEvento.CUBO_VERMELHO: 100,
    TipoEvento.CUBO_BRANCO: 120,
    TipoEvento.DERRUBOU_TUNEL: 25,
    TipoEvento.PENALIDADE: settings.PENALIDADE_VALOR,
    TipoEvento.DESCLASSIFICACAO: 0,
}

# Eventos que contam como "objeto depositado" (3º critério de desempate).
OBJETOS_DEPOSITAVEIS: frozenset[TipoEvento] = frozenset(
    {
        TipoEvento.BOLA_LARANJA,
        TipoEvento.BOLA_PRATA,
        TipoEvento.BOLA_VERMELHA,
        TipoEvento.CUBO_AZUL,
        TipoEvento.CUBO_VERMELHO,
        TipoEvento.CUBO_BRANCO,
    }
)


def valor_do_evento(tipo: TipoEvento) -> int:
    return TABELA_PONTOS[tipo]


def conta_objeto(tipo: TipoEvento) -> bool:
    return tipo in OBJETOS_DEPOSITAVEIS


async def registrar_evento(
    session: AsyncSession,
    partida: Partida,
    juiz_id: str,
    evt: WSEvento,
) -> EventoPontuacao:
    """Aplica as regras de um evento e persiste o log imutável.

    Efeitos colaterais conforme o regulamento:
      * DERRUBOU_TUNEL -> +25 e elimina o robô que o derrubou (robo1/robo2).
      * DESCLASSIFICACAO -> muda o status da partida (zera no ranking).
    """
    tipo = evt.evento
    # AJUSTE é autoridade exclusiva da Organização (endpoint REST). Nunca pode
    # chegar pelo WebSocket do árbitro — senão o PWA escolheria o próprio valor.
    if tipo == TipoEvento.AJUSTE:
        raise ValueError("AJUSTE não pode ser enviado pelo árbitro")
    valor = valor_do_evento(tipo)
    objeto = conta_objeto(tipo)
    robo_alvo: int | None = None

    if tipo == TipoEvento.DERRUBOU_TUNEL:
        robo_alvo = evt.robo if evt.robo in (1, 2) else 1
        if robo_alvo == 1:
            partida.robo1_ativo = False
        else:
            partida.robo2_ativo = False

    if tipo == TipoEvento.DESCLASSIFICACAO:
        partida.status = StatusPartida.DESCLASSIFICADA

    if evt.tempo_decorrido_ms is not None:
        partida.tempo_decorrido_ms = evt.tempo_decorrido_ms

    evento = EventoPontuacao(
        partida_id=partida.id,
        juiz_id=juiz_id,
        tipo_evento=tipo,
        valor_calculado=valor,
        objeto_depositado=objeto,
        robo_alvo=robo_alvo,
    )
    session.add(evento)
    await session.commit()
    await session.refresh(evento)
    await session.refresh(partida)
    return evento


# --------------------------- Estorno (desfazer) ---------------------------
# Correção de cliques acidentais sem violar a imutabilidade do log: em vez de
# apagar/editar eventos, inserimos um ESTORNO compensatório (valor negativo) que
# referencia o evento cancelado em ``estorna_evento_id``.

async def _eventos_da_partida(
    session: AsyncSession, partida_id: int
) -> list[EventoPontuacao]:
    return list(
        await session.scalars(
            select(EventoPontuacao)
            .where(EventoPontuacao.partida_id == partida_id)
            .order_by(EventoPontuacao.id)
        )
    )


def _pendentes(
    eventos: list[EventoPontuacao], incluir_ajuste: bool
) -> list[EventoPontuacao]:
    """Eventos ainda 'em pé' (não estornados) e elegíveis a estorno.

    Sempre exclui os próprios ESTORNO (não se estorna um estorno). O árbitro não
    pode mexer no AJUSTE da Organização (``incluir_ajuste=False``); a própria
    Organização pode (REST).
    """
    revertidos = {
        e.estorna_evento_id for e in eventos if e.estorna_evento_id is not None
    }
    excluidos = {TipoEvento.ESTORNO}
    if not incluir_ajuste:
        excluidos.add(TipoEvento.AJUSTE)
    return [
        e for e in eventos if e.id not in revertidos and e.tipo_evento not in excluidos
    ]


def _criar_estorno(
    partida: Partida, juiz_id: str, original: EventoPontuacao
) -> EventoPontuacao:
    """Monta o ESTORNO de ``original`` e reverte seus efeitos colaterais."""
    if original.tipo_evento == TipoEvento.DERRUBOU_TUNEL:
        # Reativa o robô que havia sido eliminado pelo túnel.
        if original.robo_alvo == 1:
            partida.robo1_ativo = True
        elif original.robo_alvo == 2:
            partida.robo2_ativo = True
    if original.tipo_evento == TipoEvento.DESCLASSIFICACAO:
        # Volta a partida ao jogo (a desclassificação zerava a pontuação).
        partida.status = StatusPartida.EM_ANDAMENTO
    return EventoPontuacao(
        partida_id=partida.id,
        juiz_id=juiz_id,
        tipo_evento=TipoEvento.ESTORNO,
        valor_calculado=-original.valor_calculado,
        objeto_depositado=False,
        robo_alvo=original.robo_alvo,
        estorna_evento_id=original.id,
        motivo=f"Estorno de {original.tipo_evento.value} (#{original.id})",
    )


async def desfazer_ultimo(
    session: AsyncSession,
    partida: Partida,
    juiz_id: str,
    incluir_ajuste: bool = False,
) -> EventoPontuacao | None:
    """Estorna o último evento pendente da partida. Retorna None se não houver."""
    eventos = await _eventos_da_partida(session, partida.id)
    pendentes = _pendentes(eventos, incluir_ajuste)
    if not pendentes:
        return None
    estorno = _criar_estorno(partida, juiz_id, pendentes[-1])
    session.add(estorno)
    await session.commit()
    await session.refresh(estorno)
    await session.refresh(partida)
    return estorno


async def zerar_partida(
    session: AsyncSession,
    partida: Partida,
    juiz_id: str,
    incluir_ajuste: bool = False,
) -> list[EventoPontuacao]:
    """Estorna TODOS os eventos pendentes (zera a pontuação da partida)."""
    eventos = await _eventos_da_partida(session, partida.id)
    pendentes = _pendentes(eventos, incluir_ajuste)
    estornos = [_criar_estorno(partida, juiz_id, ev) for ev in pendentes]
    if not estornos:
        return []
    session.add_all(estornos)
    await session.commit()
    for e in estornos:
        await session.refresh(e)
    await session.refresh(partida)
    return estornos
