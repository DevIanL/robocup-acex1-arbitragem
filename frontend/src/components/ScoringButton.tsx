interface ScoringButtonProps {
  rotulo: string;
  pontos: number;
  cor: string;
  textoEscuro?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function ScoringButton({
  rotulo,
  pontos,
  cor,
  textoEscuro,
  disabled,
  onClick,
}: ScoringButtonProps) {
  const sinal = pontos > 0 ? `+${pontos}` : `${pontos}`;
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        background: cor,
        color: textoEscuro ? "var(--ink)" : "var(--on-primary)",
        border:
          cor === "#ffffff" ? "1px solid var(--hairline)" : "1px solid transparent",
        borderRadius: "var(--r-lg)",
        padding: "22px 12px",
        minHeight: 108,
        font: "700 17px/1.2 var(--font)",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        boxShadow: "var(--shadow-soft)",
        transition: "transform 0.05s ease",
      }}
      onMouseDown={(e) => (e.currentTarget.style.transform = "translateY(2px)")}
      onMouseUp={(e) => (e.currentTarget.style.transform = "translateY(0)")}
      onMouseLeave={(e) => (e.currentTarget.style.transform = "translateY(0)")}
    >
      <span>{rotulo}</span>
      <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
        {sinal}
      </span>
    </button>
  );
}
