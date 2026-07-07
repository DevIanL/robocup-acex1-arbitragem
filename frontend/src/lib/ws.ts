// WebSocket do árbitro com reconexão automática silenciosa.
// Estratégia: exponential backoff com jitter, para sobreviver às quedas de
// Wi-Fi da arena (Task 4.3).
export type WSStatus =
  | "conectando"
  | "conectado"
  | "reconectando"
  | "fechado";

export interface WSHandlers {
  onMessage: (data: any) => void;
  onStatus: (status: WSStatus) => void;
}

const BASE_MS = 500;
const FATOR = 2;
const TETO_MS = 15000;
const JITTER = 0.3;

export class ReconnectingWS {
  private ws?: WebSocket;
  private tentativa = 0;
  private fechadoPeloUsuario = false;
  private timer?: number;

  constructor(private path: string, private handlers: WSHandlers) {}

  connect() {
    this.handlers.onStatus(this.tentativa === 0 ? "conectando" : "reconectando");
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}${this.path}`);
    this.ws = ws;

    ws.onopen = () => {
      this.tentativa = 0;
      this.handlers.onStatus("conectado");
    };
    ws.onmessage = (ev) => {
      try {
        this.handlers.onMessage(JSON.parse(ev.data));
      } catch {
        /* ignora frames não-JSON */
      }
    };
    ws.onclose = () => {
      if (this.fechadoPeloUsuario) {
        this.handlers.onStatus("fechado");
      } else {
        this.agendarReconexao();
      }
    };
    ws.onerror = () => ws.close();
  }

  private agendarReconexao() {
    this.tentativa += 1;
    this.handlers.onStatus("reconectando");
    const espera = Math.min(TETO_MS, BASE_MS * FATOR ** (this.tentativa - 1));
    const comJitter = espera + Math.random() * espera * JITTER;
    this.timer = window.setTimeout(() => this.connect(), comJitter);
  }

  send(obj: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
      return true;
    }
    return false;
  }

  close() {
    this.fechadoPeloUsuario = true;
    if (this.timer) window.clearTimeout(this.timer);
    this.ws?.close();
  }
}
