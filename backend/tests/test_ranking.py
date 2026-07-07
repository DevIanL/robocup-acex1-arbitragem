"""Testes do motor de ranking — melhor rodada e desempate (Sprint 3)."""
from app.enums import StatusPartida, TipoEvento
from app.models import Equipe, EventoPontuacao, Fase, Partida
from app.ranking import calcular_ranking, calcular_vagas


async def _add_evento(session, partida, valor, objeto=False):
    session.add(
        EventoPontuacao(
            partida_id=partida.id,
            juiz_id="j",
            tipo_evento=TipoEvento.BOLA_LARANJA,
            valor_calculado=valor,
            objeto_depositado=objeto,
        )
    )


async def test_melhor_rodada_e_desempate_por_tempo(session):
    # Equipe A: duas rodadas; a melhor é 100 pts no menor tempo (100s).
    a = Equipe(nome="A")
    session.add(a)
    await session.flush()
    a1 = Partida(equipe_id=a.id, tempo_decorrido_ms=200_000)
    a2 = Partida(equipe_id=a.id, tempo_decorrido_ms=100_000)
    session.add_all([a1, a2])
    await session.flush()
    await _add_evento(session, a1, 50, objeto=True)
    await _add_evento(session, a2, 100, objeto=True)

    # Equipe B: 100 pts, porém tempo maior (150s) -> perde no 2º critério.
    b = Equipe(nome="B")
    session.add(b)
    await session.flush()
    b1 = Partida(equipe_id=b.id, tempo_decorrido_ms=150_000)
    session.add(b1)
    await session.flush()
    await _add_evento(session, b1, 100, objeto=True)
    await session.commit()

    rank = await calcular_ranking(session)
    assert rank[0]["equipe_nome"] == "A"
    assert rank[0]["melhor_pontuacao"] == 100
    assert rank[0]["tempo_ms"] == 100_000
    assert rank[1]["equipe_nome"] == "B"
    assert [l["posicao"] for l in rank] == [1, 2]


async def test_ajuste_da_organizacao_afeta_pontuacao(session):
    # Equipe D: 100 pts no jogo + ajuste de −30 da Organização -> 70 no ranking.
    d = Equipe(nome="D")
    session.add(d)
    await session.flush()
    p = Partida(equipe_id=d.id, tempo_decorrido_ms=120_000)
    session.add(p)
    await session.flush()
    await _add_evento(session, p, 100, objeto=True)
    session.add(
        EventoPontuacao(
            partida_id=p.id,
            juiz_id="organizacao",
            tipo_evento=TipoEvento.AJUSTE,
            valor_calculado=-30,
            objeto_depositado=False,
            motivo="Penalidade revisada",
        )
    )
    await session.commit()

    rank = await calcular_ranking(session)
    linha = next(l for l in rank if l["equipe_nome"] == "D")
    assert linha["melhor_pontuacao"] == 70
    # ajuste não conta como objeto depositado (3º critério)
    assert linha["objetos"] == 1


async def test_partida_desclassificada_conta_zero(session):
    c = Equipe(nome="C")
    session.add(c)
    await session.flush()
    p = Partida(
        equipe_id=c.id,
        status=StatusPartida.DESCLASSIFICADA,
        tempo_decorrido_ms=120_000,
    )
    session.add(p)
    await session.flush()
    await _add_evento(session, p, 999, objeto=True)
    await session.commit()

    rank = await calcular_ranking(session)
    linha = next(l for l in rank if l["equipe_nome"] == "C")
    assert linha["melhor_pontuacao"] == 0


async def test_em_andamento_marca_equipe_na_arena(session):
    e = Equipe(nome="Arena")
    session.add(e)
    await session.flush()
    session.add(Partida(equipe_id=e.id, status=StatusPartida.EM_ANDAMENTO))
    f = Equipe(nome="Fora")
    session.add(f)
    await session.flush()
    session.add(Partida(equipe_id=f.id, status=StatusPartida.AGENDADA))
    await session.commit()

    rank = await calcular_ranking(session)
    assert next(l for l in rank if l["equipe_nome"] == "Arena")["em_andamento"] is True
    assert next(l for l in rank if l["equipe_nome"] == "Fora")["em_andamento"] is False


async def test_calcular_vagas_pela_maior_fase(session):
    # Sem fase eliminatória -> 0 (sem corte).
    assert await calcular_vagas(session) == 0

    session.add_all(
        [
            Fase(nome="Classificatória", ordem=0),
            Fase(nome="Quartas de final", ordem=1),
            Fase(nome="Semifinal", ordem=2),
            Fase(nome="Final", ordem=3),
        ]
    )
    await session.commit()
    # Maior fase eliminatória presente é "Quartas de final" -> top 8.
    assert await calcular_vagas(session) == 8
