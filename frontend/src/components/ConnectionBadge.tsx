import type { WSStatus } from "../lib/ws";

const CORES: Record<WSStatus, string> = {
  conectando: "var(--accent-sky)",
  conectado: "var(--accent-green)",
  reconectando: "var(--accent-orange)",
  fechado: "var(--ink-faint)",
};

const ROTULOS: Record<WSStatus, string> = {
  conectando: "Conectando…",
  conectado: "Conectado",
  reconectando: "Reconectando…",
  fechado: "Desconectado",
};

export function ConnectionBadge({ status }: { status: WSStatus }) {
  return (
    <span
      className="pill"
      style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          background: CORES[status],
          boxShadow:
            status === "reconectando" ? "0 0 0 3px rgba(221,91,0,0.2)" : "none",
        }}
      />
      {ROTULOS[status]}
    </span>
  );
}
