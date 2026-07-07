import { Fragment, useLayoutEffect, useRef } from "react";
import type { RankingEntry } from "../lib/api";

function tempo(ms: number): string {
  if (!ms) return "—";
  const total = Math.floor(ms / 1000);
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

const MEDALHAS = ["🥇", "🥈", "🥉"];
// pos | equipe | objetos | tempo | pontos (pontos na extrema direita, em destaque)
const COLS = "72px 1fr 90px 110px 150px";

export function Leaderboard({
  ranking,
  vagas = 0,
}: {
  ranking: RankingEntry[];
  vagas?: number;
}) {
  // FLIP: anima a troca de posições deslizando as linhas. Usamos <div> (não <tr>)
  // porque transform em linha de tabela é pouco confiável entre navegadores.
  const rowRefs = useRef(new Map<number, HTMLDivElement>());
  const prevTop = useRef(new Map<number, number>());

  useLayoutEffect(() => {
    const novos = new Map<number, number>();
    rowRefs.current.forEach((el, id) =>
      novos.set(id, el.getBoundingClientRect().top)
    );
    novos.forEach((top, id) => {
      const anterior = prevTop.current.get(id);
      if (anterior === undefined) return;
      const delta = anterior - top;
      if (!delta) return;
      const el = rowRefs.current.get(id);
      if (!el) return;
      el.style.transition = "none";
      el.style.transform = `translateY(${delta}px)`;
      requestAnimationFrame(() => {
        el.style.transition = "";
        el.style.transform = "";
      });
    });
    prevTop.current = novos;
  }, [ranking]);

  return (
    <div
      style={{
        background: "var(--surface)",
        color: "var(--ink)",
        borderRadius: "var(--r-lg)",
        overflow: "hidden",
        border: "1px solid var(--hairline)",
      }}
    >
      {/* Cabeçalho */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: COLS,
          background: "var(--canvas-soft)",
        }}
      >
        <Th>#</Th>
        <Th>Equipe</Th>
        <Th align="right">Objetos</Th>
        <Th align="right">Tempo</Th>
        <Th align="right">Pontos</Th>
      </div>

      {ranking.map((e) => {
        const classificado = vagas > 0 && e.posicao <= vagas;
        const corte = vagas > 0 && e.posicao === vagas;
        return (
          <Fragment key={e.equipe_id}>
            <div
              ref={(el) => {
                if (el) rowRefs.current.set(e.equipe_id, el);
                else rowRefs.current.delete(e.equipe_id);
              }}
              className="lb-row"
              style={{
                display: "grid",
                gridTemplateColumns: COLS,
                alignItems: "center",
                borderTop: "1px solid var(--hairline)",
                background: e.em_andamento
                  ? "rgba(0,117,222,0.08)"
                  : classificado
                    ? "rgba(26,174,57,0.10)"
                    : undefined,
                boxShadow: e.em_andamento
                  ? "inset 0 0 0 2px var(--primary)"
                  : undefined,
              }}
            >
              <Td>
                <span style={{ fontSize: 26, fontWeight: 800 }}>
                  {MEDALHAS[e.posicao - 1] ?? e.posicao}
                </span>
              </Td>
              <Td>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <strong
                    style={{
                      fontSize: 22,
                      fontWeight: 800,
                      letterSpacing: "0.01em",
                    }}
                  >
                    {e.equipe_nome}
                  </strong>
                  {e.em_andamento && (
                    <span className="selo-aovivo">● AO VIVO</span>
                  )}
                </div>
              </Td>
              <Td align="right" muted>
                <span style={{ fontSize: 18 }}>{e.objetos}</span>
              </Td>
              <Td align="right" muted>
                <span style={{ fontSize: 18, fontVariantNumeric: "tabular-nums" }}>
                  {tempo(e.tempo_ms)}
                </span>
              </Td>
              <Td align="right">
                <span
                  style={{
                    fontSize: 34,
                    fontWeight: 900,
                    letterSpacing: "-0.01em",
                    color: "var(--primary)",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {e.melhor_pontuacao}
                </span>
              </Td>
            </div>
            {corte && (
              <div
                aria-hidden
                style={{
                  padding: "6px 16px",
                  background: "var(--accent-green)",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  textAlign: "center",
                }}
              >
                ✓ Corte de classificação — top {vagas}
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

function Th({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <div
      style={{
        textAlign: align,
        padding: "14px 16px",
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        color: "var(--ink-muted)",
      }}
    >
      {children}
    </div>
  );
}

function Td({
  children,
  align = "left",
  muted,
}: {
  children: React.ReactNode;
  align?: "left" | "right";
  muted?: boolean;
}) {
  return (
    <div
      style={{
        textAlign: align,
        padding: "16px",
        fontSize: 16,
        color: muted ? "var(--ink-muted)" : undefined,
      }}
    >
      {children}
    </div>
  );
}
