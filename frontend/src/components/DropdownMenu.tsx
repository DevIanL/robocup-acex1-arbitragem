// Menu suspenso ancorado a um botão "kebab" (⋮). Fecha ao clicar fora ou Esc.
// Uso: <DropdownMenu itens={[{ rotulo, onClick, perigo? }, ...]} />
import { useEffect, useRef, useState } from "react";

export interface MenuItem {
  rotulo: string;
  onClick: () => void;
  perigo?: boolean;
}

export function DropdownMenu({
  itens,
  rotulo = "⋮",
}: {
  itens: MenuItem[];
  rotulo?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setAberto(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [aberto]);

  return (
    <div className="menu-wrap" ref={ref}>
      <button
        className="btn utility"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
      >
        {rotulo}
      </button>
      {aberto && (
        <div className="menu" role="menu">
          {itens.map((it, i) => (
            <button
              key={i}
              role="menuitem"
              className={`menu-item${it.perigo ? " perigo" : ""}`}
              onClick={() => {
                setAberto(false);
                it.onClick();
              }}
            >
              {it.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
