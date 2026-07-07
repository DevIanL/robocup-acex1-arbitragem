# DESIGN.md - Arquitetura e Modelagem
**Stack Tecnológico:** FastAPI (Python), PostgreSQL, Redis Pub/Sub, React/Vue (Frontend).

## 1. Padrões de Comunicação (Rede)
*   **Árbitro (Escrita):** WebSockets com proteção Two-Step Handshake.
*   **Telão (Leitura):** Server-Sent Events (SSE) rodando de forma unidirecional.

## 2. Modelagem do Banco de Dados (Ajustado às Regras)
Para garantir a lisura e evitar que o frontend envie pontuações arbitrárias, o frontend enviará apenas o *TIPO* de evento, e o backend (FastAPI) atribuirá o valor dos pontos com base no regulamento oficial.

**Tabela `Equipe`:** `id`, `nome`, `membros`.
**Tabela `Partida`:** `id`, `equipe_id`, `fase_torneio (CLASSIFICATORIA|SEMIFINAL|FINAL)` [6], `status`, `tempo_decorrido_ms`.
**Tabela `Evento_Pontuacao` (Log Imutável):** 
*   `id`
*   `partida_id`
*   `juiz_id`
*   `tipo_evento` (Enum: `BOLA_LARANJA`, `BOLA_PRATA`, `BOLA_VERMELHA`, `CUBO_AZUL`, `CUBO_VERMELHO`, `CUBO_BRANCO`, `DERRUBOU_TUNEL`, `PENALIDADE`, `DESCLASSIFICACAO`).
*   `valor_calculado` (Integer) - *Gerado no servidor (+10, +20, -10, etc).*
*   `objeto_depositado` (Boolean) - *Usado para o 3º critério de desempate.*
*   `timestamp`

## 3. Lógica do Motor de Ranking
A query SQL agregada para o SSE do Telão fará um `GROUP BY equipe_id` buscando o `MAX(pontuacao_da_partida)` [4]. 