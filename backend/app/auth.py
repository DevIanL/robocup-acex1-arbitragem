"""Autenticação two-step: login REST emite um ticket assinado; o WebSocket o valida.

Para o MVP os juízes vêm de uma lista fixa. Em produção, troque ``JUIZES`` por
uma tabela no banco e mantenha o mesmo fluxo de ticket.
"""
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from .config import settings

# juiz_id -> pin (MVP). 4 juízes de exemplo (2 por partida).
JUIZES: dict[str, str] = {f"juiz{i}": "1234" for i in range(1, 5)}

_serializer = URLSafeTimedSerializer(settings.SECRET_KEY, salt="ws-ticket")


def autenticar(juiz_id: str, pin: str | None) -> bool:
    esperado = JUIZES.get(juiz_id)
    return esperado is not None and pin == esperado


def emitir_ticket(juiz_id: str) -> str:
    return _serializer.dumps({"juiz_id": juiz_id})


def validar_ticket(ticket: str | None) -> str | None:
    """Retorna o juiz_id se o ticket for válido e não expirado; senão None."""
    if not ticket:
        return None
    try:
        data = _serializer.loads(ticket, max_age=settings.TICKET_TTL_SECONDS)
    except (BadSignature, SignatureExpired):
        return None
    return data.get("juiz_id")
