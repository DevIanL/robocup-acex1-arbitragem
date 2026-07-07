"""Testes do motor de regras (Sprint 2)."""
from app.enums import StatusPartida, TipoEvento
from app.models import Equipe, EventoPontuacao, Partida
from app.ranking import calcular_ranking
from app.schemas import WSEvento
from app.scoring import (
    _eventos_da_partida,
    conta_objeto,
    desfazer_ultimo,
    registrar_evento,
    valor_do_evento,
    zerar_partida,
)


def test_tabela_de_pontos():
    assert valor_do_evento(TipoEvento.BOLA_LARANJA) == 10
    assert valor_do_evento(TipoEvento.BOLA_PRATA) == 20
    assert valor_do_evento(TipoEvento.BOLA_VERMELHA) == 30
    assert valor_do_evento(TipoEvento.CUBO_AZUL) == 80
    assert valor_do_evento(TipoEvento.CUBO_VERMELHO) == 100
    assert valor_do_evento(TipoEvento.CUBO_BRANCO) == 120
    assert valor_do_evento(TipoEvento.DERRUBOU_TUNEL) == 25
    assert valor_do_evento(TipoEvento.PENALIDADE) == -10


def test_objeto_depositado():
    assert conta_objeto(TipoEvento.CUBO_AZUL) is True
    assert conta_objeto(TipoEvento.BOLA_LARANJA) is True
    assert conta_objeto(TipoEvento.DERRUBOU_TUNEL) is False
    assert conta_objeto(TipoEvento.PENALIDADE) is False


async def _nova_partida(session) -> Partida:
    eq = Equipe(nome="Teste", membros="a,b")
    session.add(eq)
    await session.flush()
    p = Partida(equipe_id=eq.id)
    session.add(p)
    await session.commit()
    await session.refresh(p)
    return p


async def test_tunel_elimina_robo(session):
    p = await _nova_partida(session)
    ev = await registrar_evento(
        session, p, "juiz1", WSEvento(evento=TipoEvento.DERRUBOU_TUNEL, robo=2)
    )
    assert ev.valor_calculado == 25
    assert ev.robo_alvo == 2
    assert p.robo2_ativo is False
    assert p.robo1_ativo is True


async def test_desclassificacao_muda_status(session):
    p = await _nova_partida(session)
    await registrar_evento(
        session, p, "juiz1", WSEvento(evento=TipoEvento.DESCLASSIFICACAO)
    )
    assert p.status == StatusPartida.DESCLASSIFICADA


async def test_penalidade_configuravel(session):
    p = await _nova_partida(session)
    ev = await registrar_evento(
        session, p, "juiz1", WSEvento(evento=TipoEvento.PENALIDADE)
    )
    assert ev.valor_calculado == -10
    assert ev.objeto_depositado is False


# --------------------------- Estorno ---------------------------
async def test_desfazer_ultimo_reverte_tunel(session):
    p = await _nova_partida(session)
    await registrar_evento(session, p, "juiz1", WSEvento(evento=TipoEvento.CUBO_AZUL))
    await registrar_evento(
        session, p, "juiz1", WSEvento(evento=TipoEvento.DERRUBOU_TUNEL, robo=1)
    )
    assert p.robo1_ativo is False

    est = await desfazer_ultimo(session, p, "juiz1")
    assert est is not None
    assert est.tipo_evento == TipoEvento.ESTORNO
    assert est.valor_calculado == -25
    assert p.robo1_ativo is True  # robô reativado pela reversão do efeito


async def test_desfazer_desclassificacao_volta_status(session):
    p = await _nova_partida(session)
    await registrar_evento(
        session, p, "juiz1", WSEvento(evento=TipoEvento.DESCLASSIFICACAO)
    )
    assert p.status == StatusPartida.DESCLASSIFICADA
    await desfazer_ultimo(session, p, "juiz1")
    assert p.status == StatusPartida.EM_ANDAMENTO


async def test_zerar_partida_estorna_todos(session):
    p = await _nova_partida(session)
    await registrar_evento(session, p, "juiz1", WSEvento(evento=TipoEvento.CUBO_AZUL))
    await registrar_evento(session, p, "juiz1", WSEvento(evento=TipoEvento.BOLA_LARANJA))

    estornos = await zerar_partida(session, p, "juiz1")
    assert len(estornos) == 2

    evs = await _eventos_da_partida(session, p.id)
    assert sum(e.valor_calculado for e in evs) == 0  # tudo compensado
    # Idempotente: nada pendente para zerar de novo.
    assert await zerar_partida(session, p, "juiz1") == []


async def test_arbitro_nao_estorna_ajuste_da_organizacao(session):
    p = await _nova_partida(session)
    session.add(
        EventoPontuacao(
            partida_id=p.id,
            juiz_id="organizacao",
            tipo_evento=TipoEvento.AJUSTE,
            valor_calculado=50,
        )
    )
    await session.commit()
    # Árbitro não enxerga o AJUSTE como pendente.
    assert await desfazer_ultimo(session, p, "juiz1", incluir_ajuste=False) is None
    # Organização pode estornar o próprio ajuste.
    est = await desfazer_ultimo(session, p, "organizacao", incluir_ajuste=True)
    assert est is not None and est.valor_calculado == -50


async def test_ranking_ignora_objetos_estornados(session):
    p = await _nova_partida(session)
    await registrar_evento(session, p, "juiz1", WSEvento(evento=TipoEvento.CUBO_AZUL))
    await registrar_evento(session, p, "juiz1", WSEvento(evento=TipoEvento.BOLA_LARANJA))
    await desfazer_ultimo(session, p, "juiz1")  # estorna a bola laranja

    ranking = await calcular_ranking(session)
    linha = next(l for l in ranking if l["partida_id"] == p.id)
    assert linha["melhor_pontuacao"] == 80  # 80 + 10 − 10
    assert linha["objetos"] == 1  # só o cubo conta; a bola estornada não
