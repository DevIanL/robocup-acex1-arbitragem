"""Enums do domínio.

Obs.: a fase do torneio NÃO é mais um enum fixo — virou cadastro dinâmico
(tabela ``Fase``), para permitir chaveamentos com Oitavas, Quartas, etc.
"""
import enum


class StatusPartida(str, enum.Enum):
    AGENDADA = "AGENDADA"
    EM_ANDAMENTO = "EM_ANDAMENTO"
    FINALIZADA = "FINALIZADA"
    DESCLASSIFICADA = "DESCLASSIFICADA"


class TipoEvento(str, enum.Enum):
    BOLA_LARANJA = "BOLA_LARANJA"
    BOLA_PRATA = "BOLA_PRATA"
    BOLA_VERMELHA = "BOLA_VERMELHA"
    CUBO_AZUL = "CUBO_AZUL"
    CUBO_VERMELHO = "CUBO_VERMELHO"
    CUBO_BRANCO = "CUBO_BRANCO"
    DERRUBOU_TUNEL = "DERRUBOU_TUNEL"
    PENALIDADE = "PENALIDADE"
    DESCLASSIFICACAO = "DESCLASSIFICACAO"
    # Ajuste manual da Organização (+N/−N). NÃO vem do PWA do árbitro; o valor é
    # definido pelo organizador (autoridade explícita, auditável via motivo).
    AJUSTE = "AJUSTE"
    # Estorno: cancela um evento anterior sem editar o log (insere um evento
    # compensatório com valor negativo). Usado para corrigir cliques acidentais
    # (desfazer último) ou zerar a partida. O valor é SEMPRE do servidor.
    ESTORNO = "ESTORNO"
