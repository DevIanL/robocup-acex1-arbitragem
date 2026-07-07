// Rótulos legíveis (PT) para os tipos de evento de pontuação.
export const ROTULO_EVENTO: Record<string, string> = {
  BOLA_LARANJA: "Bola Laranja",
  BOLA_PRATA: "Bola Prata",
  BOLA_VERMELHA: "Bola Vermelha",
  CUBO_AZUL: "Cubo Azul",
  CUBO_VERMELHO: "Cubo Vermelho",
  CUBO_BRANCO: "Cubo Branco",
  DERRUBOU_TUNEL: "Túnel derrubado",
  PENALIDADE: "Penalidade",
  DESCLASSIFICACAO: "Desclassificação",
  AJUSTE: "Ajuste (organização)",
  ESTORNO: "Estorno",
};

export function rotuloEvento(tipo: string): string {
  return ROTULO_EVENTO[tipo] ?? tipo;
}

// Formata o valor de pontos com sinal (+10, −10, 0).
export function sinalPontos(valor: number): string {
  if (valor > 0) return `+${valor}`;
  if (valor < 0) return `−${Math.abs(valor)}`;
  return "0";
}

// Horário curto HH:MM:SS a partir de um ISO timestamp.
export function horaCurta(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR");
}
