"""E2E manual: login -> WS (via proxy do Vite) -> placar reflete a pontuação."""
import asyncio
import json
import urllib.request

import websockets

PROXY = "http://localhost:5173"
WS_PROXY = "ws://localhost:5173"


def _post(path, body):
    req = urllib.request.Request(
        PROXY + path,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as r:
        return json.load(r)


def _get(path):
    with urllib.request.urlopen(PROXY + path, timeout=5) as r:
        return json.load(r)


async def main():
    login = _post("/api/auth/login", {"juiz_id": "juiz2", "pin": "1234"})
    ticket = login["ticket"]
    print("login OK, ticket recebido")

    url = f"{WS_PROXY}/ws/partida/3?ticket={ticket}"
    async with websockets.connect(url) as ws:
        ola = json.loads(await ws.recv())
        assert ola["tipo"] == "conectado", ola
        print("WS conectado via proxy:", ola["tipo"])

        await ws.send(json.dumps({"evento": "CUBO_VERMELHO", "tempo_decorrido_ms": 123000}))
        resp = json.loads(await ws.recv())
        print("evento registrado:", resp["evento"], resp["valor_calculado"])
        assert resp["valor_calculado"] == 100

        await ws.send(json.dumps({"evento": "DERRUBOU_TUNEL", "robo": 2}))
        resp2 = json.loads(await ws.recv())
        print("tunel:", resp2["valor_calculado"], "robo2_ativo=", resp2["robo2_ativo"])
        assert resp2["valor_calculado"] == 25 and resp2["robo2_ativo"] is False

    await asyncio.sleep(0.3)
    placar = _get("/api/placar")
    linha = next(l for l in placar["ranking"] if l["partida_id"] == 3)
    print("placar partida 3 -> pontos:", linha["melhor_pontuacao"], "tempo:", linha["tempo_ms"], "pos:", linha["posicao"])
    assert linha["melhor_pontuacao"] == 125  # 100 + 25
    assert linha["tempo_ms"] == 123000
    print("\n[OK] E2E (login REST -> WS pelo proxy -> regras -> placar)")


asyncio.run(main())
