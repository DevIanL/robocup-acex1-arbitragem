"""Passo 1 do handshake: login REST que devolve o ticket do WebSocket."""
from fastapi import APIRouter, HTTPException

from .. import auth
from ..config import settings
from ..schemas import LoginRequest, LoginResponse

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
async def login(body: LoginRequest) -> LoginResponse:
    if not auth.autenticar(body.juiz_id, body.pin):
        raise HTTPException(status_code=401, detail="Credenciais inválidas")
    ticket = auth.emitir_ticket(body.juiz_id)
    return LoginResponse(
        juiz_id=body.juiz_id,
        ticket=ticket,
        expires_in=settings.TICKET_TTL_SECONDS,
    )
