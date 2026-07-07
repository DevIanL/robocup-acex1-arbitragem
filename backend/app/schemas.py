"""Schemas Pydantic v2 para REST, WebSocket e SSE."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from .enums import StatusPartida, TipoEvento


# ---------- Fase (chaveamento) ----------
class FaseCreate(BaseModel):
    nome: str


class FaseUpdate(BaseModel):
    nome: str | None = None
    ordem: int | None = None


class FaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nome: str
    ordem: int


class ChaveamentoGerar(BaseModel):
    """Gera a escada de fases pelo nº de equipes na eliminatória (2|4|8|16)."""

    num_equipes: int
    incluir_classificatoria: bool = True


# ---------- Equipe ----------
class EquipeCreate(BaseModel):
    nome: str
    membros: list[str] = []


class EquipeUpdate(BaseModel):
    nome: str | None = None
    membros: list[str] | None = None


class EquipeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nome: str
    membros: list[str]


# ---------- Partida ----------
class PartidaCreate(BaseModel):
    equipe_id: int
    fase: str = "Classificatória"


class PartidaUpdate(BaseModel):
    status: StatusPartida | None = None
    tempo_decorrido_ms: int | None = None
    fase: str | None = None
    robo1_ativo: bool | None = None
    robo2_ativo: bool | None = None


class AjusteCreate(BaseModel):
    """Ajuste manual de pontos pela Organização (+N/−N, com justificativa)."""

    delta: int
    motivo: str


class PartidaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    equipe_id: int
    fase: str
    status: StatusPartida
    tempo_decorrido_ms: int
    robo1_ativo: bool
    robo2_ativo: bool


class PartidaDetalhe(PartidaOut):
    """Partida com o nome da equipe — usado na seleção do árbitro."""

    equipe_nome: str


# ---------- Evento ----------
class EventoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    partida_id: int
    juiz_id: str
    tipo_evento: TipoEvento
    valor_calculado: int
    objeto_depositado: bool
    robo_alvo: int | None
    motivo: str | None = None
    estorna_evento_id: int | None = None
    timestamp: datetime


# ---------- Auth (two-step) ----------
class LoginRequest(BaseModel):
    juiz_id: str
    pin: str | None = None


class LoginResponse(BaseModel):
    juiz_id: str
    ticket: str
    expires_in: int


# ---------- WebSocket (entrada do árbitro) ----------
class WSEvento(BaseModel):
    """Payload mínimo enviado pelo PWA. O servidor calcula os pontos."""

    evento: TipoEvento
    robo: int | None = None  # alvo do DERRUBOU_TUNEL (1|2)
    tempo_decorrido_ms: int | None = None


# ---------- Ranking (saída SSE) ----------
class RankingEntry(BaseModel):
    posicao: int
    equipe_id: int
    equipe_nome: str
    melhor_pontuacao: int
    tempo_ms: int
    objetos: int
    em_andamento: bool = False
    partida_id: int | None = None


class RankingSnapshot(BaseModel):
    ranking: list[RankingEntry]
    vagas_classificacao: int = 0
    atualizado_em: datetime
