import { useEffect, useRef, useState } from "react";

interface TimerProps {
  duracaoMs: number; // 6 minutos
  alertaMs: number; // 3m30s -> Robô 1 liberado da Zona A
  rodando: boolean;
  resetKey: number; // muda para zerar
  onElapsed: (ms: number) => void;
  grande?: boolean; // cronômetro gigante (zona crítica do árbitro)
}

function formata(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

// Beep curto via WebAudio (sem assets externos).
function beep(duracao = 600, freq = 880) {
  try {
    const ctx = new (window.AudioContext ||
      (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    osc.type = "sine";
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duracao / 1000);
    osc.start();
    osc.stop(ctx.currentTime + duracao / 1000);
  } catch {
    /* navegador sem AudioContext */
  }
}

export function Timer({
  duracaoMs,
  alertaMs,
  rodando,
  resetKey,
  onElapsed,
  grande,
}: TimerProps) {
  const [elapsed, setElapsed] = useState(0);
  const [alertaAtivo, setAlertaAtivo] = useState(false);
  const inicioRef = useRef<number | null>(null);
  const acumuladoRef = useRef(0);
  const alertaDisparadoRef = useRef(false);

  // Reset
  useEffect(() => {
    acumuladoRef.current = 0;
    inicioRef.current = null;
    alertaDisparadoRef.current = false;
    setAlertaAtivo(false);
    setElapsed(0);
    onElapsed(0);
  }, [resetKey]);

  useEffect(() => {
    if (!rodando) {
      if (inicioRef.current !== null) {
        acumuladoRef.current += performance.now() - inicioRef.current;
        inicioRef.current = null;
      }
      return;
    }
    inicioRef.current = performance.now();
    const id = window.setInterval(() => {
      const agora =
        acumuladoRef.current +
        (inicioRef.current ? performance.now() - inicioRef.current : 0);
      const limitado = Math.min(agora, duracaoMs);
      setElapsed(limitado);
      onElapsed(Math.floor(limitado));

      if (!alertaDisparadoRef.current && agora >= alertaMs) {
        alertaDisparadoRef.current = true;
        setAlertaAtivo(true);
        beep();
        setTimeout(() => setAlertaAtivo(false), 6000);
      }
      if (agora >= duracaoMs) {
        window.clearInterval(id);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [rodando, duracaoMs, alertaMs]);

  const restante = duracaoMs - elapsed;
  const progresso = Math.min(100, (elapsed / duracaoMs) * 100);
  const acabando = restante <= 30000;

  return (
    <div
      className="card elevated"
      style={{
        textAlign: "center",
        background: alertaAtivo ? "var(--accent-orange)" : "var(--surface)",
        color: alertaAtivo ? "var(--on-primary)" : "var(--ink)",
        transition: "background 0.3s ease",
      }}
    >
      <div className="eyebrow" style={{ color: "inherit" }}>
        Tempo de prova {acabando ? "• reta final" : ""}
      </div>
      <div
        style={{
          fontSize: grande ? 104 : 64,
          fontWeight: grande ? 800 : 700,
          letterSpacing: "-0.04em",
          lineHeight: 1,
          fontVariantNumeric: "tabular-nums",
          color: acabando && !alertaAtivo ? "var(--desclassificacao)" : "inherit",
        }}
      >
        {formata(restante)}
      </div>
      <div
        style={{
          height: 6,
          background: "var(--hairline)",
          borderRadius: "var(--r-full)",
          overflow: "hidden",
          marginTop: 12,
        }}
      >
        <div
          style={{
            width: `${progresso}%`,
            height: "100%",
            background: "var(--primary)",
            transition: "width 0.2s linear",
          }}
        />
      </div>
      {alertaAtivo && (
        <div style={{ marginTop: 12, fontWeight: 600 }}>
          ⚠️ 3m30s — Robô 1 liberado da Zona A
        </div>
      )}
    </div>
  );
}
