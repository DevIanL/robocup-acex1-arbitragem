"""E2E da Organização: ajuste de pontos, edição de tempo/robôs, SSE e
rejeição de AJUSTE pelo árbitro (anti-fraude). Requer os 2 servidores no ar."""
import asyncio
import json
import urllib.request

import websockets

PROXY = "http://localhost:5173"
WS_PROXY = "ws://localhost:5173"


def _req(path, body=None, method="GET"):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        PROXY + path,
        data=data,
        headers={"Content-Type": "application/json"},
        method=method,
    )
    with urllib.request.urlopen(req, timeout=5) as r:
        return json.load(r) if r.length != 0 else None


def _pontos_partida(pid):
    placar = _req("/api/placar")
    linha = next((l for l in placar["ranking"] if l["partida_id"] == pid), None)
    return linha


async def main():
    PID = 3  # partida já pontuada pelo e2e_check (125 pts) — ou rode-o antes

    # ---- 1. Estado inicial ----
    antes = _pontos_partida(PID)
    base = antes["melhor_pontuacao"] if antes else 0
    print(f"pontos antes do ajuste: {base}")

    # ---- 2. Ajuste de pontos pela Organização (+50, com motivo) ----
    ev = _req(
        f"/api/admin/partidas/{PID}/ajuste",
        {"delta": 50, "motivo": "Bônus de revisão"},
        method="POST",
    )
    assert ev["tipo_evento"] == "AJUSTE", ev
    assert ev["valor_calculado"] == 50 and ev["juiz_id"] == "organizacao"
    assert ev["motivo"] == "Bônus de revisão"
    print("ajuste registrado:", ev["valor_calculado"], "motivo:", ev["motivo"])

    await asyncio.sleep(0.3)
    depois = _pontos_partida(PID)
    print(f"pontos depois do ajuste: {depois['melhor_pontuacao']}")
    assert depois["melhor_pontuacao"] == base + 50

    # ---- 3. Edição de tempo + robôs pela Organização ----
    patched = _req(
        f"/api/admin/partidas/{PID}",
        {"tempo_decorrido_ms": 200000, "robo1_ativo": False},
        method="PATCH",
    )
    assert patched["tempo_decorrido_ms"] == 200000
    assert patched["robo1_ativo"] is False
    print("patch OK -> tempo:", patched["tempo_decorrido_ms"], "robo1:", patched["robo1_ativo"])
    await asyncio.sleep(0.3)
    assert _pontos_partida(PID)["tempo_ms"] == 200000

    # ---- 4. SSE reflete uma nova correção ----
    import threading
    recebidos = []

    def ouvir_sse():
        with urllib.request.urlopen(PROXY + "/api/placar/stream", timeout=8) as r:
            for raw in r:
                linha = raw.decode().strip()
                if linha.startswith("data:"):
                    recebidos.append(linha)
                    if len(recebidos) >= 2:  # snapshot inicial + 1 update
                        return

    t = threading.Thread(target=ouvir_sse, daemon=True)
    t.start()
    await asyncio.sleep(0.5)
    _req(
        f"/api/admin/partidas/{PID}/ajuste",
        {"delta": -10, "motivo": "ajuste SSE"},
        method="POST",
    )
    t.join(timeout=5)
    assert len(recebidos) >= 2, f"SSE não emitiu update (recebidos={len(recebidos)})"
    print(f"SSE emitiu {len(recebidos)} mensagens (inclui update apos ajuste)")

    # ---- 5. Árbitro NÃO pode enviar AJUSTE (anti-fraude) ----
    login = _req("/api/auth/login", {"juiz_id": "juiz1", "pin": "1234"}, "POST")
    url = f"{WS_PROXY}/ws/partida/{PID}?ticket={login['ticket']}"
    async with websockets.connect(url) as ws:
        ola = json.loads(await ws.recv())
        assert ola["tipo"] == "conectado"
        await ws.send(json.dumps({"evento": "AJUSTE", "tempo_decorrido_ms": 1000}))
        resp = json.loads(await ws.recv())
        assert resp["tipo"] == "erro", resp
        print("arbitro tentou AJUSTE -> rejeitado:", resp["detalhe"])
        # conexão segue viva: um evento normal ainda funciona
        await ws.send(json.dumps({"evento": "BOLA_LARANJA"}))
        ok = json.loads(await ws.recv())
        assert ok["tipo"] == "evento_registrado" and ok["valor_calculado"] == 10
        print("apos rejeicao, evento normal ainda funciona:", ok["valor_calculado"])

    print("\n[OK] E2E Organizacao (ajuste + tempo/robos + SSE + anti-fraude)")


asyncio.run(main())
