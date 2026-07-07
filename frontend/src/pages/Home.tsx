import { Link } from "react-router-dom";

export function Home() {
  return (
    <div className="container">
      <div
        style={{
          background: "var(--secondary)",
          color: "var(--on-primary)",
          borderRadius: "var(--r-xl)",
          padding: "48px 32px",
          marginBottom: "var(--s-xl)",
        }}
      >
        <div className="eyebrow" style={{ color: "var(--accent-sky)" }}>
          RoboCup ACEX1 · Arbitragem em tempo real
        </div>
        <h1 style={{ fontSize: 54, letterSpacing: "-0.035em", marginTop: 12 }}>
          Pontuação ao vivo, ranking automático.
        </h1>
        <p style={{ fontSize: 18, maxWidth: 620, color: "#cdd3f0" }}>
          Plataforma de monitoramento humano para o torneio de robótica: árbitros
          pontuam pelo PWA, o servidor calcula os pontos e o telão atualiza o
          ranking pela melhor rodada de cada equipe.
        </p>
        <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
          <Link className="btn primary" to="/arbitro">
            Abrir painel do árbitro
          </Link>
          <Link
            className="btn"
            to="/telao"
            style={{ background: "transparent", color: "#fff" }}
          >
            Ver telão
          </Link>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "var(--s-md)",
        }}
      >
        <Card titulo="Organização" desc="Cadastre as 17 duplas e gerencie o chaveamento." to="/admin" />
        <Card titulo="Árbitro (PWA)" desc="Cronômetro de 6 min, botões de pontuação e penalidades." to="/arbitro" />
        <Card titulo="Telão" desc="Leaderboard passivo que atualiza sozinho via SSE." to="/telao" />
      </div>
    </div>
  );
}

function Card({ titulo, desc, to }: { titulo: string; desc: string; to: string }) {
  return (
    <Link to={to} className="card elevated" style={{ display: "block", color: "inherit" }}>
      <h3>{titulo}</h3>
      <p className="muted" style={{ margin: 0 }}>
        {desc}
      </p>
    </Link>
  );
}
