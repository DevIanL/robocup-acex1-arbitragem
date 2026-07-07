// Assinatura do Telão via Server-Sent Events. O EventSource já reconecta
// sozinho em caso de queda.
import type { RankingSnapshot } from "./api";

export function assinarPlacar(
  onData: (snapshot: RankingSnapshot) => void,
  onErro?: () => void
): EventSource {
  const es = new EventSource("/api/placar/stream");
  es.onmessage = (e) => {
    try {
      onData(JSON.parse(e.data) as RankingSnapshot);
    } catch {
      /* ignora */
    }
  };
  if (onErro) es.onerror = () => onErro();
  return es;
}
