# 👨‍🏫 Guia de Instalação e Execução — RoboCup ACEX1

Este guia ensina, **do zero**, como instalar tudo o que é necessário e rodar o
**Sistema de Arbitragem ACEX1** na sua máquina. Não é preciso conhecimento
prévio do projeto — basta seguir os passos na ordem.

Há comandos separados para **Windows (PowerShell)** e para **macOS / Linux
(terminal)**. Use o bloco do seu sistema.

---

## 📌 O que é este sistema

Uma plataforma de arbitragem **em tempo real** para um torneio de robótica.
Ela tem três telas (todas no mesmo programa):

| Tela | Endereço | Para quê |
|---|---|---|
| **Organização** | `/admin` | cadastrar equipes, fases e partidas |
| **Árbitro (PWA)** | `/arbitro` | o juiz pontua a partida pelo celular/PC |
| **Telão** | `/telao` | ranking ao vivo, em tela cheia |

O programa tem duas partes que rodam **ao mesmo tempo**:
- **Backend** (servidor, em Python) — calcula os pontos e guarda os dados.
- **Frontend** (a interface, em React) — as telas que você abre no navegador.

Você vai abrir **dois terminais**: um para o backend, outro para o frontend.

---

## 1️⃣ Pré-requisitos (instalar uma vez)

Você precisa de **3 programas**. Instale e depois confira a versão.

| Programa | Versão mínima | Para quê |
|---|---|---|
| **Git** | qualquer recente | baixar o código |
| **Python** | **3.12** | rodar o backend |
| **Node.js** (vem com o `npm`) | **18 ou superior** | rodar o frontend |

### Como instalar

**Windows**
- Git: https://git-scm.com/download/win (instalador padrão, tudo "Next").
- Python 3.12: https://www.python.org/downloads/ — na primeira tela do
  instalador, **marque a caixa “Add python.exe to PATH”**.
- Node.js (LTS): https://nodejs.org/en/download — instalador padrão.

**macOS** (com [Homebrew](https://brew.sh))
```bash
brew install git python@3.12 node
```

**Linux (Ubuntu/Debian)**
```bash
sudo apt update
sudo apt install -y git python3.12 python3.12-venv nodejs npm
```

### Conferir se instalou (rode em qualquer terminal)
```bash
git --version
python --version      # no Windows; se não achar, tente: py --version
node --version
npm --version
```
> ⚠️ O `python --version` **precisa mostrar 3.12.x**. No Windows, se `python`
> não funcionar, use `py -3.12` no lugar de `python` nos passos seguintes.

---

## 2️⃣ Baixar o projeto (clonar)

Escolha uma pasta e clone o repositório (troque a URL pela que recebeu):

```bash
git clone https://github.com/DevIanL/robocup-acex1-arbitragem.git
cd robocup-acex1-arbitragem
```

Todos os comandos abaixo assumem que você está **dentro dessa pasta**
(`robocup-acex1-arbitragem`).

---

## 3️⃣ Rodar o BACKEND (1º terminal)

O backend roda em Python dentro de um **ambiente virtual** (`.venv`) — uma
"caixinha" isolada para as dependências não sujarem seu sistema.

### Windows (PowerShell)
```powershell
# Criar o ambiente virtual (só na 1ª vez)
py -3.12 -m venv .venv

# Ativar o ambiente (o prompt passa a mostrar "(.venv)")
.venv\Scripts\Activate.ps1

# Instalar as dependências do backend (só na 1ª vez)
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt

# Entrar na pasta do backend e subir o servidor
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

### macOS / Linux (terminal)
```bash
# Criar o ambiente virtual (só na 1ª vez)
python3.12 -m venv .venv

# Ativar o ambiente (o prompt passa a mostrar "(.venv)")
source .venv/bin/activate

# Instalar as dependências do backend (só na 1ª vez)
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt

# Entrar na pasta do backend e subir o servidor
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

✅ **Deu certo se** aparecer algo como `Uvicorn running on http://127.0.0.1:8000`.
- A API fica em **http://localhost:8000** · a documentação em **http://localhost:8000/docs**.
- No **primeiro boot**, o banco de dados (`acex1.db`) é **criado e populado
  automaticamente com 17 equipes** — você não precisa configurar banco nenhum.

> ℹ️ **Deixe este terminal aberto** rodando. Ele é o servidor. Para parar, use
> `Ctrl + C`.
>
> 🔒 **Importante:** o servidor deve rodar com **1 worker só** (é o padrão do
> comando acima). Ele usa um "correio interno" de mensagens que vive dentro de um
> único processo; com mais workers o Telão para de atualizar ao vivo.

---

## 4️⃣ Rodar o FRONTEND (2º terminal)

**Abra um novo terminal** (não feche o do backend) e vá para a pasta do projeto
de novo. Aqui é igual em todos os sistemas:

```bash
cd frontend
npm install       # baixa as dependências (só na 1ª vez; pode demorar)
npm run dev
```

✅ **Deu certo se** aparecer `Local: http://localhost:5173/`.
Abra esse endereço no navegador.

> O frontend já sabe conversar com o backend na porta 8000 (ele redireciona as
> chamadas `/api` e `/ws` automaticamente). Por isso o backend **precisa estar na
> porta 8000**.

---

## 5️⃣ Usar o sistema (teste rápido)

Com os dois terminais rodando, abra no navegador:

1. **http://localhost:5173/admin** — cadastre uma ou duas **equipes** e crie uma
   **fase** e uma **partida**.
2. **http://localhost:5173/arbitro** — faça login com um juiz de teste:
   - Usuário: **`juiz1`** (ou `juiz2`, `juiz3`, `juiz4`)
   - PIN: **`1234`**
   
   Selecione a partida, clique em **▶ Iniciar** e registre alguns pontos.
3. **http://localhost:5173/telao** — abra em **outra aba**. O ranking deve
   **atualizar ao vivo** conforme o árbitro pontua. 🎉

Se o telão reage em tempo real ao que o árbitro faz, está tudo funcionando
(backend, WebSocket e o stream ao vivo).

---

## 6️⃣ (Opcional) Rodar os testes automatizados

Com o ambiente do backend ativado (`.venv`):

```bash
# Testes do backend (a partir da pasta backend/)
cd backend
python -m pytest -q

# Checagem de tipos do frontend (a partir da pasta frontend/)
cd ../frontend
npx tsc --noEmit
```

---

## 🛠️ Solução de problemas

| Problema | Solução |
|---|---|
| **PowerShell recusa `Activate.ps1`** (erro de "execução de scripts desabilitada") | Rode antes, **nesta janela**: `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` e ative de novo. Alternativa: no **Prompt de Comando (cmd)** use `.venv\Scripts\activate.bat`. |
| **`python` não é reconhecido (Windows)** | Use `py -3.12` no lugar de `python`. Se nem `py` existir, reinstale o Python marcando **“Add to PATH”**. |
| **Versão do Python não é 3.12** | Instale a 3.12 e crie a venv apontando para ela (`py -3.12 -m venv .venv` / `python3.12 -m venv .venv`). |
| **Porta 8000 ocupada** | Feche o outro programa que a usa. (Mudar a porta do backend exigiria ajustar o proxy do frontend — prefira liberar a 8000.) |
| **`npm` muito lento ou com erro** | Apague a pasta `frontend/node_modules` e rode `npm install` de novo. Confirme `node --version` ≥ 18. |
| **Telão não atualiza ao vivo** | Confirme que o backend está rodando com **1 worker** (o comando padrão deste guia) e que a porta é a **8000**. |
| **Quero começar do zero** | Pare os servidores (`Ctrl+C`), apague o arquivo `backend/acex1.db` e suba o backend de novo — ele recria o banco com as 17 equipes. |

---

## 📄 Mais detalhes

O `README.md` traz a arquitetura, as regras de pontuação e as variáveis de
ambiente opcionais. Este guia foca só em **colocar para rodar**.
