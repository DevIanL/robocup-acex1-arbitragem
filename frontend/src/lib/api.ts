// Cliente REST. Em dev o Vite faz proxy de /api -> backend:8000.
export interface Equipe {
  id: number;
  nome: string;
  membros: string[];
}

export interface Fase {
  id: number;
  nome: string;
  ordem: number;
}

export interface Partida {
  id: number;
  equipe_id: number;
  equipe_nome?: string;
  fase: string;
  status: string;
  tempo_decorrido_ms: number;
  robo1_ativo: boolean;
  robo2_ativo: boolean;
}

export interface Evento {
  id: number;
  partida_id: number;
  juiz_id: string;
  tipo_evento: string;
  valor_calculado: number;
  objeto_depositado: boolean;
  robo_alvo: number | null;
  motivo?: string | null;
  estorna_evento_id?: number | null;
  timestamp: string;
}

export interface RankingEntry {
  posicao: number;
  equipe_id: number;
  equipe_nome: string;
  melhor_pontuacao: number;
  tempo_ms: number;
  objetos: number;
  em_andamento: boolean;
  partida_id: number | null;
}

export interface RankingSnapshot {
  ranking: RankingEntry[];
  vagas_classificacao: number;
  atualizado_em: string;
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const detalhe = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${detalhe}`);
  }
  return res.json() as Promise<T>;
}

async function vazio(res: Response): Promise<void> {
  if (!res.ok) {
    const detalhe = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${detalhe}`);
  }
}

const jsonHeaders = { "Content-Type": "application/json" };

// ---------- Auth ----------
export async function login(juizId: string, pin: string) {
  return json<{ juiz_id: string; ticket: string; expires_in: number }>(
    await fetch("/api/auth/login", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ juiz_id: juizId, pin }),
    })
  );
}

// ---------- Equipes ----------
export async function listarEquipes() {
  return json<Equipe[]>(await fetch("/api/admin/equipes"));
}

export async function criarEquipe(nome: string, membros: string[]) {
  return json<Equipe>(
    await fetch("/api/admin/equipes", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ nome, membros }),
    })
  );
}

export async function atualizarEquipe(
  id: number,
  body: { nome?: string; membros?: string[] }
) {
  return json<Equipe>(
    await fetch(`/api/admin/equipes/${id}`, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify(body),
    })
  );
}

export async function excluirEquipe(id: number) {
  return vazio(await fetch(`/api/admin/equipes/${id}`, { method: "DELETE" }));
}

export async function excluirTodasEquipes() {
  return vazio(await fetch("/api/admin/equipes", { method: "DELETE" }));
}

// ---------- Fases ----------
export async function listarFases() {
  return json<Fase[]>(await fetch("/api/admin/fases"));
}

export async function criarFase(nome: string) {
  return json<Fase>(
    await fetch("/api/admin/fases", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ nome }),
    })
  );
}

export async function atualizarFase(
  id: number,
  body: { nome?: string; ordem?: number }
) {
  return json<Fase>(
    await fetch(`/api/admin/fases/${id}`, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify(body),
    })
  );
}

export async function excluirFase(id: number) {
  return vazio(await fetch(`/api/admin/fases/${id}`, { method: "DELETE" }));
}

export async function gerarChaveamento(
  numEquipes: number,
  incluirClassificatoria: boolean
) {
  return json<Fase[]>(
    await fetch("/api/admin/chaveamento/gerar", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        num_equipes: numEquipes,
        incluir_classificatoria: incluirClassificatoria,
      }),
    })
  );
}

// ---------- Partidas ----------
export async function listarPartidas() {
  return json<Partida[]>(await fetch("/api/partidas"));
}

export async function criarPartida(equipeId: number, fase: string) {
  return json<Partida>(
    await fetch("/api/admin/partidas", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ equipe_id: equipeId, fase }),
    })
  );
}

export async function atualizarPartida(
  partidaId: number,
  body: {
    status?: string;
    tempo_decorrido_ms?: number;
    fase?: string;
    robo1_ativo?: boolean;
    robo2_ativo?: boolean;
  }
) {
  return json<Partida>(
    await fetch(`/api/admin/partidas/${partidaId}`, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify(body),
    })
  );
}

// Ajuste manual de pontos pela Organização (mantém o log imutável).
export async function ajustarPontos(
  partidaId: number,
  delta: number,
  motivo: string
) {
  return json<Evento>(
    await fetch(`/api/admin/partidas/${partidaId}/ajuste`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ delta, motivo }),
    })
  );
}

// Estorno pela Organização (mantém o log imutável): desfaz o último evento ou
// zera a pontuação inteira da partida. O árbitro usa o mesmo recurso via WS.
export async function desfazerUltimo(partidaId: number) {
  return json<Evento | null>(
    await fetch(`/api/admin/partidas/${partidaId}/desfazer`, { method: "POST" })
  );
}

export async function zerarPontuacao(partidaId: number) {
  return json<Evento[]>(
    await fetch(`/api/admin/partidas/${partidaId}/zerar`, { method: "POST" })
  );
}

export async function excluirPartida(id: number) {
  return vazio(await fetch(`/api/admin/partidas/${id}`, { method: "DELETE" }));
}

export async function excluirTodasPartidas() {
  return vazio(await fetch("/api/admin/partidas", { method: "DELETE" }));
}

export async function listarEventos(partidaId: number) {
  return json<Evento[]>(await fetch(`/api/partidas/${partidaId}/eventos`));
}

// ---------- Placar ----------
export async function placarAtual() {
  return json<RankingSnapshot>(await fetch("/api/placar"));
}
