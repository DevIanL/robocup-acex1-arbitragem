# TASK.md - Sprints de Execução para o MVP

## Sprint 1: Infraestrutura e Modelos
*   **Task 1.1:** Setup FastAPI, Uvicorn, PostgreSQL e Redis.
*   **Task 1.2:** Implementar modelos `Equipe`, `Partida` e `Evento_Pontuacao` com os Enums das cores das bolas e cubos.
*   **Task 1.3:** Criar seed de banco de dados populando exatamente **17 equipes** para a fase classificatória inicial [6].

## Sprint 2: Motor de Regras e WebSocket (Backend)
*   **Task 2.1:** Implementar a lógica de Autenticação Two-Step (REST -> WebSocket).
*   **Task 2.2:** Criar o parser de eventos no WebSocket. Quando o PWA enviar `{"evento": "CUBO_BRANCO"}`, o servidor deve registrar `valor_calculado = 120` [2].
*   **Task 2.3:** Criar a tratativa para `{"evento": "DERRUBOU_TUNEL"}`, que soma 25 pontos, mas marca o status de 1 robô da equipe como inativo [3].

## Sprint 3: Telão e Motor de Ranking (SSE)
*   **Task 3.1:** Desenvolver a View/Query do Leaderboard. O cálculo deve isolar as partidas, encontrar a melhor partida de cada equipe, e ordenar por: 1º Pontos, 2º Tempo, 3º Número de objetos [4].
*   **Task 3.2:** Criar o endpoint `/api/placar/stream` (SSE) que envia o JSON do ranking atualizado sempre que um novo evento for validado no Redis.

## Sprint 4: Frontend do Árbitro (PWA)
*   **Task 4.1:** Criar a UI Mobile. O painel deve ter os botões coloridos de pontuação (Laranja +10, Prata +20, Vermelha +30, etc).
*   **Task 4.2:** Implementar um cronômetro de 6 minutos no topo da tela [11]. Adicionar um **Alerta Visual automático aos 3m:30s** avisando que o Robô 1 pode sair da Zona A [5].
*   **Task 4.3:** Implementar a lógica de reconexão automática silenciosa (Exponential Backoff com Jitter) para sobrevivência às quedas de Wi-Fi da arena.