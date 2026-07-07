import { useEffect, useState } from "react";
import { assinarPlacar } from "../lib/sse";
import { placarAtual, type RankingEntry } from "../lib/api";
import { Leaderboard } from "../components/Leaderboard";

export function Telao() {
  const [ranking, setRanking] = useState<RankingEntry[]>([]);
  const [vagas, setVagas] = useState(0);
  const [online, setOnline] = useState(false);
  const [atualizado, setAtualizado] = useState<string>("");

  useEffect(() => {
    // Carrega imediato + assina o stream.
    placarAtual()
      .then((s) => {
        setRanking(s.ranking);
        setVagas(s.vagas_classificacao);
        setAtualizado(s.atualizado_em);
      })
      .catch(() => {});

    const es = assinarPlacar(
      (snap) => {
        setRanking(snap.ranking);
        setVagas(snap.vagas_classificacao);
        setAtualizado(snap.atualizado_em);
        setOnline(true);
      },
      () => setOnline(false)
    );
    es.onopen = () => setOnline(true);
    return () => es.close();
  }, []);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--secondary)",
        color: "var(--on-primary)",
        padding: "32px 40px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          marginBottom: 24,
        }}
      >
        <div>
          <div className="eyebrow" style={{ color: "var(--accent-sky)" }}>
            RoboCup ACEX1 · Classificação
          </div>
          <h1 style={{ fontSize: 54, letterSpacing: "-0.035em", margin: 0 }}>
            Telão ao vivo
          </h1>
        </div>
        <span
          className="pill"
          style={{
            color: "#fff",
            borderColor: "rgba(255,255,255,0.3)",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: online ? "var(--accent-green)" : "var(--ink-faint)",
            }}
          />
          {online ? "Ao vivo" : "Reconectando…"}
        </span>
      </div>

      <Leaderboard ranking={ranking} vagas={vagas} />

      {atualizado && (
        <div style={{ marginTop: 16, color: "#aab2e0", fontSize: 13 }}>
          Atualizado às {new Date(atualizado).toLocaleTimeString("pt-BR")} ·
          ranking pela melhor rodada (pontos · menor tempo · objetos)
          {vagas > 0 && ` · classificam os ${vagas} primeiros`}
        </div>
      )}
    </div>
  );
}
