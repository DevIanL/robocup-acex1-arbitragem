"""Modelos ORM: Fase, Equipe, Partida e Evento_Pontuacao (log imutável)."""
from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base
from .enums import StatusPartida, TipoEvento


def _agora() -> datetime:
    return datetime.now(timezone.utc)


class Fase(Base):
    """Fase do chaveamento (cadastro dinâmico e ordenável)."""

    __tablename__ = "fases"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(60), unique=True)
    ordem: Mapped[int] = mapped_column(Integer, default=0)


class Equipe(Base):
    __tablename__ = "equipes"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(120), unique=True)
    # Lista de integrantes (1 nome por posição), armazenada como JSON.
    membros: Mapped[list[str]] = mapped_column(JSON, default=list)

    partidas: Mapped[list["Partida"]] = relationship(
        back_populates="equipe", cascade="all, delete-orphan"
    )


class Partida(Base):
    __tablename__ = "partidas"

    id: Mapped[int] = mapped_column(primary_key=True)
    equipe_id: Mapped[int] = mapped_column(ForeignKey("equipes.id"))
    # Nome da fase (texto livre, escolhido da lista de Fases cadastradas).
    fase: Mapped[str] = mapped_column(String(60), default="Classificatória")
    status: Mapped[StatusPartida] = mapped_column(
        SAEnum(StatusPartida), default=StatusPartida.AGENDADA
    )
    tempo_decorrido_ms: Mapped[int] = mapped_column(Integer, default=0)
    # Cada equipe controla 2 robôs EV3; o evento de túnel elimina um deles.
    robo1_ativo: Mapped[bool] = mapped_column(Boolean, default=True)
    robo2_ativo: Mapped[bool] = mapped_column(Boolean, default=True)

    equipe: Mapped["Equipe"] = relationship(back_populates="partidas")
    eventos: Mapped[list["EventoPontuacao"]] = relationship(
        back_populates="partida", cascade="all, delete-orphan"
    )


class EventoPontuacao(Base):
    """Log imutável. O ``valor_calculado`` é sempre gerado no servidor."""

    __tablename__ = "eventos_pontuacao"

    id: Mapped[int] = mapped_column(primary_key=True)
    partida_id: Mapped[int] = mapped_column(ForeignKey("partidas.id"))
    juiz_id: Mapped[str] = mapped_column(String(60))
    tipo_evento: Mapped[TipoEvento] = mapped_column(SAEnum(TipoEvento))
    valor_calculado: Mapped[int] = mapped_column(Integer, default=0)
    objeto_depositado: Mapped[bool] = mapped_column(Boolean, default=False)
    robo_alvo: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Justificativa de um AJUSTE feito pela Organização (auditoria); null nos
    # eventos normais de pontuação do árbitro.
    motivo: Mapped[str | None] = mapped_column(String(200), nullable=True)
    # Quando este evento é um ESTORNO, aponta para o id do evento cancelado.
    # Mantém o log imutável (não editamos o original) e evita reverter 2x o
    # mesmo evento. Null nos eventos normais.
    estorna_evento_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_agora
    )

    partida: Mapped["Partida"] = relationship(back_populates="eventos")
