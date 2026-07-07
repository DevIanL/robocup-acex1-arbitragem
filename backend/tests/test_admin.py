"""Testes dos endpoints de Organização: equipes (CRUD), fases e partidas."""
from fastapi.testclient import TestClient

from app.main import app


def test_crud_equipe_com_membros_lista():
    with TestClient(app) as client:
        # cria com lista de integrantes
        r = client.post(
            "/api/admin/equipes",
            json={"nome": "Equipe Teste CRUD", "membros": ["Ana", "Bruno", "Caio"]},
        )
        assert r.status_code == 201
        eq = r.json()
        assert eq["membros"] == ["Ana", "Bruno", "Caio"]
        eid = eq["id"]

        # atualiza nome + membros
        r2 = client.patch(
            f"/api/admin/equipes/{eid}",
            json={"nome": "Equipe Renomeada", "membros": ["Ana", "Duda"]},
        )
        assert r2.status_code == 200
        assert r2.json()["nome"] == "Equipe Renomeada"
        assert r2.json()["membros"] == ["Ana", "Duda"]

        # exclui (limpa para manter o seed de 17)
        assert client.delete(f"/api/admin/equipes/{eid}").status_code == 204
        assert client.get("/api/admin/equipes").status_code == 200


def test_fases_crud_e_ordenacao():
    with TestClient(app) as client:
        base = client.get("/api/admin/fases").json()
        nomes = [f["nome"] for f in base]
        assert "Classificatória" in nomes and "Final" in nomes

        # cria nova fase -> ordem incremental
        nova = client.post("/api/admin/fases", json={"nome": "Quartas"}).json()
        assert nova["nome"] == "Quartas"
        assert nova["ordem"] == max(f["ordem"] for f in base) + 1

        # renomeia + reordena
        r = client.patch(
            f"/api/admin/fases/{nova['id']}", json={"nome": "Quartas de final", "ordem": 2}
        )
        assert r.status_code == 200
        assert r.json()["ordem"] == 2

        # duplicada é rejeitada
        assert client.post("/api/admin/fases", json={"nome": "Final"}).status_code == 409

        # exclui
        assert client.delete(f"/api/admin/fases/{nova['id']}").status_code == 204


def test_gerar_chaveamento_escada_valida():
    with TestClient(app) as client:
        # 16 equipes + classificatória -> escada contígua até a Final, em ordem
        r = client.post(
            "/api/admin/chaveamento/gerar",
            json={"num_equipes": 16, "incluir_classificatoria": True},
        )
        assert r.status_code == 201
        nomes = [f["nome"] for f in r.json()]
        assert nomes == [
            "Classificatória",
            "Oitavas de final",
            "Quartas de final",
            "Semifinal",
            "Final",
        ]

        # gerar substitui as fases (não acumula) e a listagem reflete a ordem
        listadas = client.get("/api/admin/fases").json()
        assert [f["nome"] for f in listadas] == nomes
        assert [f["ordem"] for f in listadas] == [0, 1, 2, 3, 4]

        # sem classificatória e tamanho menor
        r2 = client.post(
            "/api/admin/chaveamento/gerar",
            json={"num_equipes": 4, "incluir_classificatoria": False},
        )
        assert [f["nome"] for f in r2.json()] == ["Semifinal", "Final"]

        # tamanho inválido é rejeitado
        assert (
            client.post(
                "/api/admin/chaveamento/gerar", json={"num_equipes": 5}
            ).status_code
            == 422
        )


def test_criar_partida_por_fase_e_status():
    with TestClient(app) as client:
        # usa a equipe 1 do seed
        nova = client.post(
            "/api/admin/partidas", json={"equipe_id": 1, "fase": "Semifinal"}
        ).json()
        assert nova["fase"] == "Semifinal"
        pid = nova["id"]

        # inicia e depois volta para AGENDADA (item 4) e finaliza (item 5)
        assert (
            client.patch(f"/api/admin/partidas/{pid}", json={"status": "EM_ANDAMENTO"}).json()[
                "status"
            ]
            == "EM_ANDAMENTO"
        )
        assert (
            client.patch(f"/api/admin/partidas/{pid}", json={"status": "AGENDADA"}).json()[
                "status"
            ]
            == "AGENDADA"
        )
        assert (
            client.patch(f"/api/admin/partidas/{pid}", json={"status": "FINALIZADA"}).json()[
                "status"
            ]
            == "FINALIZADA"
        )

        # a listagem detalhada traz o nome da equipe (seleção do árbitro)
        det = client.get("/api/partidas").json()
        alvo = next(p for p in det if p["id"] == pid)
        assert alvo["equipe_nome"] == "Equipe 01"

        # limpa
        assert client.delete(f"/api/admin/partidas/{pid}").status_code == 204


def test_organizacao_edita_tempo_e_robos():
    with TestClient(app) as client:
        pid = client.post(
            "/api/admin/partidas", json={"equipe_id": 1, "fase": "Final"}
        ).json()["id"]

        r = client.patch(
            f"/api/admin/partidas/{pid}",
            json={"tempo_decorrido_ms": 123_000, "robo2_ativo": False},
        )
        assert r.status_code == 200
        body = r.json()
        assert body["tempo_decorrido_ms"] == 123_000
        assert body["robo2_ativo"] is False
        assert body["robo1_ativo"] is True

        client.delete(f"/api/admin/partidas/{pid}")


def test_ajuste_de_pontos_registra_evento_imutavel():
    with TestClient(app) as client:
        pid = client.post(
            "/api/admin/partidas", json={"equipe_id": 1, "fase": "Final"}
        ).json()["id"]

        r = client.post(
            f"/api/admin/partidas/{pid}/ajuste",
            json={"delta": -20, "motivo": "Correção de arbitragem"},
        )
        assert r.status_code == 201
        ev = r.json()
        assert ev["tipo_evento"] == "AJUSTE"
        assert ev["valor_calculado"] == -20
        assert ev["juiz_id"] == "organizacao"
        assert ev["motivo"] == "Correção de arbitragem"
        assert ev["objeto_depositado"] is False

        # o evento aparece no histórico da partida (log)
        eventos = client.get(f"/api/partidas/{pid}/eventos").json()
        assert any(e["tipo_evento"] == "AJUSTE" and e["motivo"] for e in eventos)

        client.delete(f"/api/admin/partidas/{pid}")
