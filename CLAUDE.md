# CLAUDE.md

Contexto do projeto para o Claude Code. Leia antes de editar.

## O que é

**RoboCup ACEX1 — Sistema de Arbitragem** (MVP). Plataforma de arbitragem em
tempo real para um torneio de robótica:

- **Árbitros** pontuam pelo PWA (mobile), enviando eventos via **WebSocket**.
- **Servidor** calcula os pontos pelo regulamento (anti-fraude) e persiste um
  **log imutável** de eventos.
- **Telão** mostra o ranking ao vivo via **SSE**, ordenado pela **melhor rodada**
  de cada equipe.

Desenvolvido seguindo specs **SDD** na raiz: `REQUIREMENTS.md`, `DESIGN.md`,
`TASK.md`. A interface segue a paleta Notion (`notion-clone/DESIGN.md`).

> **SDD:** o usuário trabalha por Spec-Driven Development e **quer ser consultado
> antes de decisões de design/arquitetura**. Não altere o domínio, contratos de
> API ou modelo de dados sem alinhar primeiro.

## Arquitetura

| Camada | Tecnologia | Observação |
|---|---|---|
| Backend | FastAPI + Uvicorn | REST + WebSocket (escrita) + SSE (leitura) |
| Banco | SQLite async (SQLAlchemy 2.0, `aiosqlite`) | troca p/ PostgreSQL via `DATABASE_URL` |
| Pub/Sub | fakeredis (in-process) | troca p/ Redis com `USE_REAL_REDIS=true` |
| Frontend | React + Vite + TypeScript (PWA) | árbitro, telão e organização |

**Anti-fraude (regra central):** o PWA envia só o **tipo** do evento
(`{"evento":"CUBO_BRANCO"}`); o servidor atribui o `valor_calculado` pela tabela
oficial em `scoring.py`. Nunca aceitar pontuação vinda do cliente.

> ⚠️ **Rodar com 1 worker só.** O Pub/Sub do fakeredis é in-process; múltiplos
> workers quebram a propagação de eventos para o SSE.

## Layout do repositório

```
backend/
  app/
    main.py        # monta FastAPI: routers, WebSocket, SSE, CORS, lifespan (init_db + seed)
    config.py      # settings via env (DATABASE_URL, PENALIDADE_VALOR, SECRET_KEY, CORS_ORIGINS...)
    database.py    # engine async, Base, init_db
    enums.py       # StatusPartida, TipoEvento (fase NÃO é mais enum — virou tabela)
    models.py      # ORM: Fase, Equipe, Partida, EventoPontuacao (log imutável)
    schemas.py     # Pydantic in/out
    scoring.py     # motor de regras: TABELA_PONTOS, efeitos colaterais, registrar_evento
    ranking.py     # cálculo do leaderboard (melhor rodada)
    eventbus.py    # pub/sub (fakeredis ou Redis real)
    auth.py        # ticket assinado (SECRET_KEY) p/ handshake do WebSocket
    websocket.py   # /ws/partida/{partida_id} — canal de escrita do árbitro
    seed.py        # popula 17 equipes no primeiro boot
    routers/       # auth, admin, partidas, placar
  tests/           # pytest (conftest, test_admin, test_integration, test_ranking, test_scoring)
  e2e_check.py     # verificação E2E manual (precisa dos 2 servidores no ar)
frontend/
  src/
    App.tsx        # rotas
    pages/         # Home, Admin (Organização), Arbitro (PWA), Telao
    components/    # ScoringButton, Timer, Leaderboard, ConnectionBadge
    lib/           # api.ts (REST), ws.ts (WebSocket + reconexão), sse.ts (stream), rotulos.ts (rótulos PT)
    styles/        # tokens.css (paleta Notion), global.css
```

## Modelo de dados

- **Fase** — cadastro dinâmico e ordenável do chaveamento (`nome`, `ordem`).
  Substituiu o antigo enum fixo, para permitir Oitavas/Quartas/etc. O fluxo
  recomendado é gerar a escada de fases automaticamente (ver "Chaveamento"),
  mas o CRUD manual segue disponível para ajuste fino.
- **Equipe** — `nome` + `membros` (lista de nomes em JSON).
- **Partida** — `equipe_id`, `fase` (texto da lista de Fases), `status`,
  `tempo_decorrido_ms`, `robo1_ativo`/`robo2_ativo` (2 robôs EV3 por equipe).
- **EventoPontuacao** — log imutável; `valor_calculado` é **sempre** do servidor.

## API (prefixos)

- `POST /api/auth/login` — login do juiz (lista fixa juiz1…juiz4, PIN 1234) → ticket.
- `/api/admin/equipes` — CRUD (GET/POST/PATCH/DELETE).
- `/api/admin/fases` — CRUD de fases (GET/POST/PATCH/DELETE).
- `POST /api/admin/chaveamento/gerar` — gera a escada de fases (ver "Chaveamento").
- `/api/admin/partidas` — POST/PATCH/DELETE; `GET /api/admin/chaveamento`.
  PATCH aceita `status`, `tempo_decorrido_ms`, `fase`, `robo1_ativo`,
  `robo2_ativo` (controle/correção pela Organização).
- `POST /api/admin/partidas/{id}/ajuste` — ajuste manual de pontos pela
  Organização: `{delta, motivo}` → cria um `EventoPontuacao` tipo `AJUSTE`
  (`juiz_id="organizacao"`), mantendo o log imutável. Publica em `"ranking"`.
- `POST /api/admin/partidas/{id}/desfazer` — estorna o último evento pendente
  (Organização; `incluir_ajuste=True`). `POST /api/admin/partidas/{id}/zerar` —
  estorna todos os pendentes. Ambos criam eventos `ESTORNO` e publicam `"ranking"`.
- `/api/partidas` — listagem/detalhe e `GET /{id}/eventos` (histórico da partida).
- `/api/placar` — ranking; `GET /api/placar/stream` (SSE). Cada linha traz
  `em_andamento` (equipe com partida `EM_ANDAMENTO` → selo "AO VIVO" no telão) e o
  snapshot traz `vagas_classificacao` (derivado do chaveamento: maior fase
  eliminatória presente → top N; 0 sem eliminatória). Ver `calcular_vagas` em
  `ranking.py` (mapa `TAMANHO_POR_NOME` espelha `_NOME_POR_TAMANHO` de `admin.py`).
- `WS /ws/partida/{partida_id}` — árbitro envia eventos (requer ticket).
- `GET /api/health` — healthcheck.

## Regras de pontuação (em `scoring.py`)

Bola Laranja +10 · Prata +20 · Vermelha +30 · Cubo Azul +80 · Cubo Vermelho +100 ·
Cubo Branco +120 · Túnel +25 (elimina o robô que derrubou) · Penalidade −10
(`PENALIDADE_VALOR`). **Desclassificação** muda o status e zera a pontuação no ranking.
**Ajuste** (`AJUSTE`): correção manual de pontos pela Organização (+N/−N, com
`motivo`); só via REST (rejeitado no WebSocket do árbitro), soma no ranking, não
conta como objeto depositado.
**Estorno** (`ESTORNO`): correção de clique acidental sem violar o log imutável —
insere um evento compensatório (valor negativo) referenciando o evento cancelado
em `estorna_evento_id`. Árbitro aciona pelo WebSocket (`{"acao":"DESFAZER_ULTIMO"}`
ou `{"acao":"ZERAR"}`, sem mexer em `AJUSTE` da Organização); a Organização aciona
por REST (pode estornar `AJUSTE` também). Reverte efeitos colaterais (túnel reativa
o robô, desclassificação volta status). No ranking os pontos se anulam pela soma e
os objetos estornados deixam de contar. Funções em `scoring.py`: `desfazer_ultimo`,
`zerar_partida`.

- **Cronômetro:** 6 min, alerta visual+sonoro aos **3:30** (Robô 1 liberado da Zona A).
- **Ranking (melhor rodada):** 1º maior pontuação numa partida → 2º menor tempo →
  3º mais objetos depositados (só bolas e cubos contam).
- **Reconexão do árbitro:** WebSocket com *exponential backoff + jitter*.

## Fluxos principais

### Chaveamento (gerador de fases)
`POST /api/admin/chaveamento/gerar` recebe `{num_equipes, incluir_classificatoria}`
e **substitui atomicamente** todas as fases pela escada eliminatória, definida pelo
nº de equipes (`{2,4,8,16}` → Final/Semifinal/Quartas/Oitavas), opcionalmente
prefixada por "Classificatória". A escada é **válida por construção** (impossível
"Oitavas" sem "Quartas"); `num_equipes` fora do conjunto retorna 422. Helper:
`_escada_fases` em `routers/admin.py`, espelhado no front por `previewChaveamento`
em `pages/Admin.tsx` (prévia ao vivo). Gera **só as fases** — partidas continuam
manuais e o avanço entre fases é decidido pelo organizador. Partidas existentes
mantêm seu rótulo de fase (texto).

### Histórico da partida (árbitro)
Cada `EventoPontuacao` é persistido (log imutável). A tela do árbitro carrega o
histórico ao abrir a partida via `GET /api/partidas/{id}/eventos` e adiciona novos
eventos ao vivo: a mensagem WS `evento_registrado` carrega `id`, `timestamp` e
`juiz_id` para que o item ao vivo case com o persistido. Rótulos PT em
`frontend/src/lib/rotulos.ts` (`rotuloEvento`, `sinalPontos`, `horaCurta`).

## Como rodar

Pré-requisitos: Python 3.12 (`.venv` na raiz) · Node 18+ / npm.

```bash
# Backend (a partir da raiz)
.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
cd backend
../.venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000   # 1 worker!
# API http://localhost:8000  · Docs /docs

# Frontend
cd frontend
npm install
npm run dev    # http://localhost:5173 (proxy de /api e /ws -> :8000)
```

Rotas do app: `/` início · `/admin` Organização (equipes + gestão de fases) ·
`/arbitro` e `/arbitro/:partidaId` PWA do árbitro · `/telao` leaderboard tela cheia.

UI: o PWA do árbitro usa barra de abas no rodapé (Pontuação / Ações e Faltas /
Histórico) com zona crítica fixa (cronômetro gigante + status dos robôs); o ▶ Iniciar
marca a partida `EM_ANDAMENTO`. Confirmações/avisos usam o sistema próprio
(`components/Notifications.tsx`, hook `useNotify` → `toast`/`confirmar`), não os
diálogos do navegador. Menu ⋮ reutilizável em `components/DropdownMenu.tsx`.

No Windows/PowerShell deste ambiente, use `& "..\.venv\Scripts\python.exe"`.

## Testes e verificação

```bash
cd backend
../.venv/Scripts/python.exe -m pytest -q          # 15 testes
../.venv/Scripts/python.exe e2e_check.py          # E2E manual (2 servidores no ar)
cd ../frontend && npx tsc --noEmit                # type-check
```

Sempre rodar `pytest` (backend) e `tsc --noEmit` (frontend) antes de considerar
uma mudança pronta.

## Variáveis de ambiente (opcionais)

| Var | Default | Uso |
|---|---|---|
| `DATABASE_URL` | `sqlite+aiosqlite:///./acex1.db` | trocar por PostgreSQL |
| `PENALIDADE_VALOR` | `-10` | valor da penalidade |
| `USE_REAL_REDIS` / `REDIS_URL` | `false` / `redis://localhost:6379/0` | Redis real |
| `CORS_ORIGINS` | `http://localhost:5173,...` | origens do frontend |
| `SECRET_KEY` | `dev-secret-...` | assinatura do ticket (trocar em produção) |

## Convenções

- Código e comentários em **português**; mantenha o estilo dos arquivos vizinhos.
- O servidor é a fonte da verdade da pontuação — não confie no cliente.
- `EventoPontuacao` é log **imutável**: registre eventos novos, não edite os antigos.
- Banco é criado e populado (17 equipes) automaticamente no primeiro boot via lifespan.
```
