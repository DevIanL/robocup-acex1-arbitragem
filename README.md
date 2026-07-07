# RoboCup ACEX1 — Sistema de Arbitragem (MVP)

Plataforma de arbitragem em tempo real para o torneio de robótica: os **árbitros**
pontuam pelo PWA (WebSocket), o **servidor** calcula os pontos pelo regulamento
(anti-fraude) e o **Telão** mostra o ranking ao vivo (SSE), ordenado pela
**melhor rodada** de cada equipe.

> 👉 **Primeira vez rodando o projeto? Comece pelo [`GUIA_PROFESSOR.md`](GUIA_PROFESSOR.md)** —
> passo a passo do zero (o que instalar + como rodar) para Windows, macOS e Linux.

> Implementado seguindo os specs SDD: `REQUIREMENTS.md`, `DESIGN.md`, `TASK.md`.
> Design da interface inspirado em `notion-clone/DESIGN.md` (paleta Notion).

## Arquitetura

| Camada | Tecnologia | Observação |
|---|---|---|
| Backend | FastAPI + Uvicorn | REST + WebSocket (escrita) + SSE (leitura) |
| Banco | SQLite (async, SQLAlchemy 2.0) | troque por PostgreSQL só mudando `DATABASE_URL` |
| Pub/Sub | fakeredis (in-process) | troque por Redis com `USE_REAL_REDIS=true` + `REDIS_URL` |
| Frontend | React + Vite + TypeScript (PWA) | árbitro, telão e organização |

Fluxo anti-fraude: o PWA envia só o **tipo** do evento (`{"evento":"CUBO_BRANCO"}`)
e o servidor atribui o `valor_calculado` pela tabela oficial.

## Pré-requisitos
- **Git**
- **Python 3.12**
- **Node 18+** / npm

> Como instalar cada um, passo a passo por sistema: **[`GUIA_PROFESSOR.md`](GUIA_PROFESSOR.md)**.

## 1) Backend

Num clone novo, crie o ambiente virtual (`.venv`) na raiz antes de instalar.

**Windows (PowerShell)**
```powershell
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt

cd backend
# IMPORTANTE: 1 worker só (o Pub/Sub do fakeredis é in-process)
python -m uvicorn app.main:app --reload --port 8000
```

**macOS / Linux**
```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt

cd backend
# IMPORTANTE: 1 worker só (o Pub/Sub do fakeredis é in-process)
python -m uvicorn app.main:app --reload --port 8000
```

- API: http://localhost:8000  · Docs: http://localhost:8000/docs
- No primeiro boot o banco é criado e populado com **17 equipes** (seed).

### Testes
Com o `.venv` ativado (ver acima):
```bash
cd backend
python -m pytest -q
```

### Verificação E2E manual (com os dois servidores no ar)
```bash
cd backend
python e2e_check.py
```

## 2) Frontend

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173  (faz proxy de /api e /ws -> :8000)
```

Telas:
- `/` — início
- `/admin` — **Organização**: cadastro de equipes (nº de integrantes + um campo por
  integrante), **editar/excluir** equipes, **gestão de fases** do chaveamento
  (criar/renomear/reordenar/excluir) e partidas com status **Agendar/Iniciar/Finalizar**.
- `/arbitro` ou `/arbitro/:partidaId` — **PWA do árbitro**: após o login, o árbitro
  **seleciona uma partida registrada** (equipe · fase · status) ou **cria uma nova**
  (que já fica registrada na Organização e conta no placar). Inclui botão **Finalizar**.
- `/telao` — leaderboard passivo (tela cheia)

### Login dos árbitros (MVP)
Juízes de teste: **juiz1 … juiz4**, PIN **1234**.

## Regras implementadas
- **Pontos** (servidor): Bola Laranja +10 · Prata +20 · Vermelha +30 · Cubo Azul +80 ·
  Cubo Vermelho +100 · Cubo Branco +120 · Túnel +25 (elimina o robô que derrubou) ·
  Penalidade **−10** (configurável via `PENALIDADE_VALOR`).
- **Desclassificação**: muda o status da partida e **zera** sua pontuação no ranking.
- **Cronômetro**: 6 minutos, com **alerta visual+sonoro aos 3m30s** (Robô 1 liberado da Zona A).
- **Ranking** (melhor rodada): 1º maior pontuação numa partida, 2º menor tempo, 3º mais objetos.
- **Reconexão** do árbitro: WebSocket com *exponential backoff + jitter*.

## Variáveis de ambiente (opcionais)
| Var | Default | Uso |
|---|---|---|
| `DATABASE_URL` | `sqlite+aiosqlite:///./acex1.db` | trocar por PostgreSQL |
| `PENALIDADE_VALOR` | `-10` | valor da penalidade |
| `USE_REAL_REDIS` / `REDIS_URL` | `false` / `redis://localhost:6379/0` | usar Redis real |
| `CORS_ORIGINS` | `http://localhost:5173,...` | origens do frontend |
| `SECRET_KEY` | `dev-secret-...` | assinatura do ticket (troque em produção) |

## Premissas do MVP (ajustáveis)
- "Tempo para atingir a pontuação" = `tempo_decorrido_ms` da melhor partida.
- Alerta aos **3:30 decorridos** numa partida de 6:00.
- `objeto_depositado` conta só para bolas e cubos.
- Login de juiz simplificado (lista fixa + ticket assinado).
