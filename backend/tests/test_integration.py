"""Teste de integração: login REST -> WebSocket -> placar (Sprint 2+3)."""
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.main import app


def test_health():
    with TestClient(app) as client:
        assert client.get("/api/health").json()["status"] == "ok"


def test_seed_tem_17_equipes():
    with TestClient(app) as client:
        equipes = client.get("/api/admin/equipes").json()
        assert len(equipes) == 17


def test_login_invalido_recusado():
    with TestClient(app) as client:
        r = client.post("/api/auth/login", json={"juiz_id": "x", "pin": "y"})
        assert r.status_code == 401


def test_ws_sem_ticket_recusado():
    with TestClient(app) as client:
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/ws/partida/1") as ws:
                ws.receive_json()


def test_fluxo_completo_pontuacao():
    with TestClient(app) as client:
        login = client.post(
            "/api/auth/login", json={"juiz_id": "juiz1", "pin": "1234"}
        )
        assert login.status_code == 200
        ticket = login.json()["ticket"]

        with client.websocket_connect(f"/ws/partida/1?ticket={ticket}") as ws:
            ola = ws.receive_json()
            assert ola["tipo"] == "conectado"
            assert ola["juiz_id"] == "juiz1"

            ws.send_text('{"evento": "CUBO_BRANCO", "tempo_decorrido_ms": 90000}')
            resp = ws.receive_json()
            assert resp["valor_calculado"] == 120
            assert resp["objeto_depositado"] is True

        placar = client.get("/api/placar").json()
        linha = next(l for l in placar["ranking"] if l["partida_id"] == 1)
        assert linha["melhor_pontuacao"] == 120
        assert linha["tempo_ms"] == 90000
