// Sistema de notificações próprio do app (sem dependências externas):
//  - toast(msg, tipo)  -> notificação transitória (canto inferior).
//  - confirmar({...})   -> modal de confirmação que resolve uma Promise<boolean>.
// Substitui os confirm()/alert() nativos do navegador por UI consistente com a
// paleta Notion. Montar <NotificationsProvider> uma vez, na raiz do app.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type ToastTipo = "info" | "sucesso" | "erro";

interface Toast {
  id: number;
  mensagem: string;
  tipo: ToastTipo;
}

interface ConfirmOpts {
  titulo: string;
  mensagem?: string;
  confirmarLabel?: string;
  cancelarLabel?: string;
  perigo?: boolean;
}

interface ConfirmState extends ConfirmOpts {
  resolver: (ok: boolean) => void;
}

interface NotifyAPI {
  toast: (mensagem: string, tipo?: ToastTipo) => void;
  confirmar: (opts: ConfirmOpts) => Promise<boolean>;
}

const NotifyContext = createContext<NotifyAPI | null>(null);

export function useNotify(): NotifyAPI {
  const ctx = useContext(NotifyContext);
  if (!ctx) throw new Error("useNotify precisa do <NotificationsProvider>");
  return ctx;
}

let _id = 0;

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const remover = useCallback((id: number) => {
    setToasts((ts) => ts.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (mensagem: string, tipo: ToastTipo = "info") => {
      const id = ++_id;
      setToasts((ts) => [...ts, { id, mensagem, tipo }]);
      window.setTimeout(() => remover(id), 4000);
    },
    [remover]
  );

  const confirmar = useCallback((opts: ConfirmOpts) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ ...opts, resolver: resolve });
    });
  }, []);

  function responder(ok: boolean) {
    confirmState?.resolver(ok);
    setConfirmState(null);
  }

  return (
    <NotifyContext.Provider value={{ toast, confirmar }}>
      {children}
      <div className="toast-stack">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast ${t.tipo}`}
            role="status"
            onClick={() => remover(t.id)}
          >
            {t.mensagem}
          </div>
        ))}
      </div>
      {confirmState && (
        <ConfirmDialog estado={confirmState} onResponder={responder} />
      )}
    </NotifyContext.Provider>
  );
}

function ConfirmDialog({
  estado,
  onResponder,
}: {
  estado: ConfirmState;
  onResponder: (ok: boolean) => void;
}) {
  const confirmarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmarRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onResponder(false);
      if (e.key === "Enter") onResponder(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onResponder]);

  return (
    <div className="modal-overlay" onClick={() => onResponder(false)}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ marginTop: 0 }}>{estado.titulo}</h3>
        {estado.mensagem && (
          <p className="muted" style={{ whiteSpace: "pre-line" }}>
            {estado.mensagem}
          </p>
        )}
        <div
          style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}
        >
          <button className="btn utility" onClick={() => onResponder(false)}>
            {estado.cancelarLabel ?? "Cancelar"}
          </button>
          <button
            ref={confirmarRef}
            className="btn primary"
            style={
              estado.perigo
                ? { background: "var(--desclassificacao)" }
                : undefined
            }
            onClick={() => onResponder(true)}
          >
            {estado.confirmarLabel ?? "Confirmar"}
          </button>
        </div>
      </div>
    </div>
  );
}
