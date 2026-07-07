"""Passo 2 do handshake: canal WebSocket de escrita do árbitro.

Fluxo: o cliente conecta em ``/ws/partida/{id}?ticket=...``. O ticket vem do
login REST (passo 1). Validado o ticket, cada mensagem é um evento de pontuação;
o servidor calcula os pontos, persiste e publica no EventBus (dispara o SSE).
"""
import json

from fastapi import FastAPI, WebSocket, WebSocketDisconnect

from .auth import validar_ticket
from .config import settings
from .database import SessionLocal
from .eventbus import event_bus
from .models import Partida
from .schemas import WSEvento
from .scoring import desfazer_ultimo, registrar_evento, zerar_partida


def register(app: FastAPI) -> None:
    @app.websocket("/ws/partida/{partida_id}")
    async def ws_partida(websocket: WebSocket, partida_id: int) -> None:
        juiz_id = validar_ticket(websocket.query_params.get("ticket"))
        if juiz_id is None:
            # 4401 = unauthorized (faixa de application close codes)
            await websocket.close(code=4401)
            return

        await websocket.accept()
        await websocket.send_json(
            {
                "tipo": "conectado",
                "juiz_id": juiz_id,
                "partida_id": partida_id,
                "duracao_partida_ms": settings.DURACAO_PARTIDA_MS,
                "alerta_robo1_ms": settings.ALERTA_ROBO1_MS,
            }
        )

        try:
            while True:
                raw = await websocket.receive_text()

                # Comandos de correção (sem pontuar): {"acao": "DESFAZER_ULTIMO"|"ZERAR"}.
                try:
                    bruto = json.loads(raw)
                except Exception as exc:
                    await websocket.send_json(
                        {"tipo": "erro", "detalhe": f"payload inválido: {exc}"}
                    )
                    continue
                acao = bruto.get("acao") if isinstance(bruto, dict) else None
                if acao in ("DESFAZER_ULTIMO", "ZERAR"):
                    await _tratar_estorno(websocket, partida_id, juiz_id, acao)
                    continue

                try:
                    evt = WSEvento.model_validate(bruto)
                except Exception as exc:  # payload malformado
                    await websocket.send_json(
                        {"tipo": "erro", "detalhe": f"payload inválido: {exc}"}
                    )
                    continue

                async with SessionLocal() as session:
                    partida = await session.get(Partida, partida_id)
                    if partida is None:
                        await websocket.send_json(
                            {"tipo": "erro", "detalhe": "partida não encontrada"}
                        )
                        continue
                    try:
                        evento = await registrar_evento(
                            session, partida, juiz_id, evt
                        )
                    except ValueError as exc:  # evento não permitido pelo árbitro
                        await websocket.send_json(
                            {"tipo": "erro", "detalhe": str(exc)}
                        )
                        continue
                    resposta = {
                        "tipo": "evento_registrado",
                        "id": evento.id,
                        "timestamp": evento.timestamp.isoformat(),
                        "juiz_id": juiz_id,
                        "evento": evt.evento.value,
                        "valor_calculado": evento.valor_calculado,
                        "objeto_depositado": evento.objeto_depositado,
                        "robo1_ativo": partida.robo1_ativo,
                        "robo2_ativo": partida.robo2_ativo,
                        "status": partida.status.value,
                        "tempo_decorrido_ms": partida.tempo_decorrido_ms,
                    }

                await websocket.send_json(resposta)
                # Notifica o Telão (SSE) para recomputar o ranking.
                await event_bus.publish(
                    "ranking",
                    {"partida_id": partida_id, "evento": evt.evento.value},
                )
        except WebSocketDisconnect:
            return


async def _tratar_estorno(
    websocket: WebSocket, partida_id: int, juiz_id: str, acao: str
) -> None:
    """Aplica DESFAZER_ULTIMO ou ZERAR pedido pelo árbitro e devolve o snapshot.

    O árbitro NÃO mexe nos AJUSTEs da Organização (incluir_ajuste=False).
    """
    async with SessionLocal() as session:
        partida = await session.get(Partida, partida_id)
        if partida is None:
            await websocket.send_json(
                {"tipo": "erro", "detalhe": "partida não encontrada"}
            )
            return
        if acao == "DESFAZER_ULTIMO":
            estorno = await desfazer_ultimo(session, partida, juiz_id)
            estornos = [estorno] if estorno else []
        else:  # ZERAR
            estornos = await zerar_partida(session, partida, juiz_id)

        if not estornos:
            await websocket.send_json(
                {"tipo": "estorno_aplicado", "eventos": [], "acao": acao,
                 "robo1_ativo": partida.robo1_ativo,
                 "robo2_ativo": partida.robo2_ativo,
                 "status": partida.status.value,
                 "tempo_decorrido_ms": partida.tempo_decorrido_ms}
            )
            return

        resposta = {
            "tipo": "estorno_aplicado",
            "acao": acao,
            "eventos": [
                {
                    "id": e.id,
                    "timestamp": e.timestamp.isoformat(),
                    "juiz_id": e.juiz_id,
                    "evento": e.tipo_evento.value,
                    "valor_calculado": e.valor_calculado,
                    "objeto_depositado": e.objeto_depositado,
                }
                for e in estornos
            ],
            "robo1_ativo": partida.robo1_ativo,
            "robo2_ativo": partida.robo2_ativo,
            "status": partida.status.value,
            "tempo_decorrido_ms": partida.tempo_decorrido_ms,
        }

    await websocket.send_json(resposta)
    await event_bus.publish(
        "ranking", {"partida_id": partida_id, "evento": f"ESTORNO_{acao}"}
    )
