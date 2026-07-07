import { useEffect, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import {
  atualizarPartida,
  criarPartida,
  listarEquipes,
  listarEventos,
  listarFases,
  listarPartidas,
  login as apiLogin,
  type Equipe,
  type Fase,
  type Partida,
} from "../lib/api";
import { rotuloEvento, sinalPontos, horaCurta } from "../lib/rotulos";
import { ReconnectingWS, type WSStatus } from "../lib/ws";
import { Timer } from "../components/Timer";
import { ScoringButton } from "../components/ScoringButton";
import { ConnectionBadge } from "../components/ConnectionBadge";
import { useNotify } from "../components/Notifications";

const BOTOES = [
  { tipo: "BOLA_LARANJA", rotulo: "Bola Laranja", pontos: 10, cor: "var(--jogo-laranja)" },
  { tipo: "BOLA_PRATA", rotulo: "Bola Prata", pontos: 20, cor: "var(--jogo-prata)", textoEscuro: true },
  { tipo: "BOLA_VERMELHA", rotulo: "Bola Vermelha", pontos: 30, cor: "var(--jogo-vermelha)" },
  { tipo: "CUBO_AZUL", rotulo: "Cubo Azul", pontos: 80, cor: "var(--jogo-azul)" },
  { tipo: "CUBO_VERMELHO", rotulo: "Cubo Vermelho", pontos: 100, cor: "var(--jogo-vermelho-cubo)" },
  { tipo: "CUBO_BRANCO", rotulo: "Cubo Branco", pontos: 120, cor: "#ffffff", textoEscuro: true },
];

const DUR_PADRAO = 6 * 60 * 1000;
const ALERTA_PADRAO = 3 * 60 * 1000 + 30 * 1000;

type HistItem = {
  id: number;
  tipo: string;
  valor: number;
  hora: string;
  juiz: string;
};

export function Arbitro() {
  const params = useParams();
  const [juizId, setJuizId] = useState("juiz1");
  const [pin, setPin] = useState("1234");
  const [ticket, setTicket] = useState<string | null>(null);
  const [erro, setErro] = useState("");

  const [partida, setPartida] = useState<Partida | null>(null);

  async function fazerLogin(e: FormEvent) {
    e.preventDefault();
    setErro("");
    try {
      const r = await apiLogin(juizId, pin);
      setTicket(r.ticket);
    } catch {
      setErro("Login falhou: confira juiz/PIN (ex.: juiz1 / 1234).");
    }
  }

  if (!ticket) {
    return (
      <div className="container" style={{ maxWidth: 420 }}>
        <h1>Painel do árbitro</h1>
        <p className="muted">
          Autenticação em duas etapas: faça login (REST) para receber o ticket do
          canal de pontuação (WebSocket).
        </p>
        <form className="card elevated" onSubmit={fazerLogin}>
          <label className="eyebrow">Juiz</label>
          <input className="input" value={juizId} onChange={(e) => setJuizId(e.target.value)} />
          <label className="eyebrow" style={{ marginTop: 8, display: "block" }}>
            PIN
          </label>
          <input
            className="input"
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
          />
          <button className="btn primary" style={{ marginTop: 16, width: "100%" }}>
            Entrar
          </button>
          {erro && <p style={{ color: "var(--desclassificacao)", marginBottom: 0 }}>{erro}</p>}
        </form>
        <p className="muted" style={{ fontSize: 13 }}>
          Juízes de teste: juiz1…juiz4 · PIN 1234
        </p>
      </div>
    );
  }

  if (!partida) {
    return (
      <SelecaoPartida
        juizId={juizId}
        partidaIdInicial={params.partidaId}
        onSelecionar={setPartida}
      />
    );
  }

  return (
    <PainelArbitro
      juizId={juizId}
      ticket={ticket}
      partida={partida}
      onAtualizarPartida={setPartida}
      onTrocar={() => setPartida(null)}
    />
  );
}

// ===================== Seleção / criação da partida =====================
function SelecaoPartida({
  juizId,
  partidaIdInicial,
  onSelecionar,
}: {
  juizId: string;
  partidaIdInicial?: string;
  onSelecionar: (p: Partida) => void;
}) {
  const [partidas, setPartidas] = useState<Partida[]>([]);
  const [equipes, setEquipes] = useState<Equipe[]>([]);
  const [fases, setFases] = useState<Fase[]>([]);
  const [equipeSel, setEquipeSel] = useState<number | "">("");
  const [faseSel, setFaseSel] = useState("");
  const [erro, setErro] = useState("");

  async function carregar() {
    const [ps, eqs, fs] = await Promise.all([
      listarPartidas(),
      listarEquipes(),
      listarFases(),
    ]);
    setPartidas(ps);
    setEquipes(eqs);
    setFases(fs);
    if (!faseSel && fs.length) setFaseSel(fs[0].nome);
    // Se veio por /arbitro/:id, já entra direto naquela partida.
    if (partidaIdInicial) {
      const alvo = ps.find((p) => p.id === Number(partidaIdInicial));
      if (alvo) onSelecionar(alvo);
    }
  }

  useEffect(() => {
    carregar().catch((e) => setErro(String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function novaPartida(e: FormEvent) {
    e.preventDefault();
    if (equipeSel === "" || !faseSel) return;
    criarPartida(Number(equipeSel), faseSel)
      .then((p) => onSelecionar(p))
      .catch((err) => setErro(String(err)));
  }

  const fasesOrdenadas = [...fases].sort((a, b) => a.ordem - b.ordem);

  return (
    <div className="container" style={{ maxWidth: 720 }}>
      <h1>Escolha a partida</h1>
      <p className="muted">
        Olá, <strong>{juizId}</strong>. Selecione uma partida cadastrada para
        arbitrar — ou crie uma nova (ela fica registrada na Organização e conta
        no placar).
      </p>
      {erro && <div className="card" style={{ borderColor: "var(--desclassificacao)" }}>{erro}</div>}

      <form className="card elevated" onSubmit={novaPartida}>
        <h3>Criar nova partida</h3>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select
            className="input"
            style={{ flex: 1, minWidth: 160 }}
            value={equipeSel}
            onChange={(e) => setEquipeSel(e.target.value ? Number(e.target.value) : "")}
          >
            <option value="">Equipe…</option>
            {equipes.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.nome}
              </option>
            ))}
          </select>
          <select
            className="input"
            style={{ flex: 1, minWidth: 140 }}
            value={faseSel}
            onChange={(e) => setFaseSel(e.target.value)}
          >
            {fasesOrdenadas.map((f) => (
              <option key={f.id} value={f.nome}>
                {f.nome}
              </option>
            ))}
          </select>
          <button className="btn primary">Criar e arbitrar →</button>
        </div>
      </form>

      <h3 style={{ marginTop: 24 }}>Partidas cadastradas</h3>
      <div style={{ display: "grid", gap: 8 }}>
        {partidas.length === 0 && (
          <p className="muted">Nenhuma partida cadastrada ainda.</p>
        )}
        {partidas.map((p) => (
          <button
            key={p.id}
            className="card"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              textAlign: "left",
              cursor: "pointer",
            }}
            onClick={() => onSelecionar(p)}
          >
            <span className="pill" style={{ minWidth: 36, textAlign: "center" }}>
              #{p.id}
            </span>
            <strong style={{ flex: 1 }}>{p.equipe_nome ?? `Equipe ${p.equipe_id}`}</strong>
            <span className="pill">{p.fase}</span>
            <span className="muted" style={{ fontSize: 13 }}>
              {p.status}
            </span>
            <span style={{ color: "var(--primary)" }}>Arbitrar →</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ===================== Painel de pontuação =====================
function PainelArbitro({
  juizId,
  ticket,
  partida,
  onAtualizarPartida,
  onTrocar,
}: {
  juizId: string;
  ticket: string;
  partida: Partida;
  onAtualizarPartida: (p: Partida) => void;
  onTrocar: () => void;
}) {
  const { toast, confirmar } = useNotify();
  const [aba, setAba] = useState<"pontuacao" | "acoes" | "historico">(
    "pontuacao"
  );
  const [status, setStatus] = useState<WSStatus>("fechado");
  const [rodando, setRodando] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [ultimo, setUltimo] = useState("");
  const [roboTunel, setRoboTunel] = useState<1 | 2>(1);
  const [robos, setRobos] = useState({ r1: partida.robo1_ativo, r2: partida.robo2_ativo });
  const [statusPartida, setStatusPartida] = useState(partida.status);
  const [limites, setLimites] = useState({ dur: DUR_PADRAO, alerta: ALERTA_PADRAO });
  const [historico, setHistorico] = useState<HistItem[]>([]);
  const [erro, setErro] = useState("");

  const wsRef = useRef<ReconnectingWS | null>(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    const ws = new ReconnectingWS(
      `/ws/partida/${partida.id}?ticket=${encodeURIComponent(ticket)}`,
      {
        onStatus: setStatus,
        onMessage: (msg) => {
          if (msg.tipo === "conectado") {
            setLimites({ dur: msg.duracao_partida_ms, alerta: msg.alerta_robo1_ms });
          } else if (msg.tipo === "evento_registrado") {
            setUltimo(`${rotuloEvento(msg.evento)} (${sinalPontos(msg.valor_calculado)})`);
            setRobos({ r1: msg.robo1_ativo, r2: msg.robo2_ativo });
            setStatusPartida(msg.status);
            setHistorico((h) => [
              {
                id: msg.id,
                tipo: msg.evento,
                valor: msg.valor_calculado,
                hora: horaCurta(msg.timestamp),
                juiz: msg.juiz_id,
              },
              ...h,
            ]);
          } else if (msg.tipo === "estorno_aplicado") {
            setRobos({ r1: msg.robo1_ativo, r2: msg.robo2_ativo });
            setStatusPartida(msg.status);
            if (msg.eventos?.length) {
              const aviso =
                msg.acao === "ZERAR"
                  ? `Pontuação zerada (${msg.eventos.length} estornos)`
                  : "Último evento desfeito";
              setUltimo(aviso);
              toast(aviso, "sucesso");
              setHistorico((h) => [
                ...msg.eventos
                  .map((e: any) => ({
                    id: e.id,
                    tipo: e.evento,
                    valor: e.valor_calculado,
                    hora: horaCurta(e.timestamp),
                    juiz: e.juiz_id,
                  }))
                  .reverse(),
                ...h,
              ]);
            } else {
              toast("Nada para desfazer nesta partida.", "info");
            }
          } else if (msg.tipo === "erro") {
            setErro(msg.detalhe);
          }
        },
      }
    );
    ws.connect();
    wsRef.current = ws;
    return () => ws.close();
  }, [ticket, partida.id, toast]);

  // Carrega o histórico persistido da partida (mais recente no topo).
  useEffect(() => {
    listarEventos(partida.id)
      .then((evs) =>
        setHistorico(
          evs
            .map((e) => ({
              id: e.id,
              tipo: e.tipo_evento,
              valor: e.valor_calculado,
              hora: horaCurta(e.timestamp),
              juiz: e.juiz_id,
            }))
            .reverse()
        )
      )
      .catch(() => setHistorico([]));
  }, [partida.id]);

  function enviar(evento: string, extra: Record<string, unknown> = {}) {
    const ok = wsRef.current?.send({
      evento,
      tempo_decorrido_ms: elapsedRef.current,
      ...extra,
    });
    if (!ok) setErro("Sem conexão — evento não enviado. Aguarde reconectar.");
  }

  // ▶ Iniciar: começa o cronômetro e, se a partida ainda estava AGENDADA, marca
  // EM_ANDAMENTO no servidor (faz a equipe aparecer "AO VIVO" no telão).
  function iniciar() {
    setRodando(true);
    if (statusPartida === "AGENDADA") {
      atualizarPartida(partida.id, { status: "EM_ANDAMENTO" })
        .then((p) => {
          setStatusPartida(p.status);
          onAtualizarPartida(p);
        })
        .catch((e) => toast(String(e), "erro"));
    }
  }

  function desfazer() {
    setErro("");
    const ok = wsRef.current?.send({ acao: "DESFAZER_ULTIMO" });
    if (!ok) toast("Sem conexão — aguarde reconectar e tente de novo.", "erro");
  }

  async function zerar() {
    const ok = await confirmar({
      titulo: "Zerar pontuação?",
      mensagem:
        "Cada evento desta partida será estornado (o histórico é mantido). Esta ação é difícil de reverter.",
      confirmarLabel: "Zerar tudo",
      perigo: true,
    });
    if (!ok) return;
    setErro("");
    const enviado = wsRef.current?.send({ acao: "ZERAR" });
    if (!enviado)
      toast("Sem conexão — aguarde reconectar e tente de novo.", "erro");
  }

  async function desclassificar() {
    const ok = await confirmar({
      titulo: "Desclassificar equipe?",
      mensagem:
        "A pontuação desta partida será zerada no ranking. Você pode desfazer pela aba de correções.",
      confirmarLabel: "Desclassificar",
      perigo: true,
    });
    if (ok) enviar("DESCLASSIFICACAO");
  }

  async function finalizar() {
    const ok = await confirmar({
      titulo: "Finalizar partida?",
      mensagem: "A pontuação fica registrada e a partida é encerrada.",
      confirmarLabel: "Finalizar",
    });
    if (!ok) return;
    setRodando(false);
    atualizarPartida(partida.id, {
      status: "FINALIZADA",
      tempo_decorrido_ms: elapsedRef.current,
    })
      .then((p) => {
        setStatusPartida(p.status);
        onAtualizarPartida(p);
        toast("Partida finalizada.", "sucesso");
      })
      .catch((e) => toast(String(e), "erro"));
  }

  const desclassificada = statusPartida === "DESCLASSIFICADA";
  const bloqueado = desclassificada || statusPartida === "FINALIZADA";
  const bolas = BOTOES.slice(0, 3);
  const cubos = BOTOES.slice(3);

  return (
    <div className="container" style={{ maxWidth: 560 }}>
      {/* ===== Zona crítica: sempre visível (equipe, cronômetro, controles, robôs) ===== */}
      <div className="arb-criticos">
        <div className="card arb-header">
          <button className="btn utility" onClick={onTrocar}>
            ← Voltar
          </button>
          <div style={{ flex: 1 }}>
            <div className="eyebrow">
              Partida #{partida.id} · {partida.fase} · {juizId}
            </div>
            <strong style={{ fontSize: 18 }}>
              {partida.equipe_nome ?? `Equipe ${partida.equipe_id}`}
            </strong>{" "}
            <span className="muted">· {statusPartida}</span>
          </div>
          <ConnectionBadge status={status} />
        </div>

        <div className="card elevated">
          <Timer
            grande
            duracaoMs={limites.dur}
            alertaMs={limites.alerta}
            rodando={rodando}
            resetKey={resetKey}
            onElapsed={(ms) => (elapsedRef.current = ms)}
          />

          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button
              className="btn primary"
              style={{ flex: 1 }}
              disabled={bloqueado}
              onClick={iniciar}
            >
              ▶ Iniciar
            </button>
            <button
              className="btn"
              style={{ flex: 1 }}
              onClick={() => setRodando(false)}
            >
              ⏸ Pausar
            </button>
            <button
              className="btn"
              style={{ flex: 1 }}
              onClick={() => {
                setRodando(false);
                setResetKey((k) => k + 1);
              }}
            >
              ↺ Zerar
            </button>
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <RoboStatus n={1} ativo={robos.r1} />
            <RoboStatus n={2} ativo={robos.r2} />
          </div>
        </div>
      </div>

      {/* ===== Conteúdo da aba ativa ===== */}
      <div className="arb-tab-conteudo">
        {aba === "pontuacao" && (
          <>
            <div className="arb-block">
              <span className="eyebrow arb-secao-titulo">Bolas</span>
              <div className="arb-grid">
                {bolas.map((b) => (
                  <ScoringButton
                    key={b.tipo}
                    rotulo={b.rotulo}
                    pontos={b.pontos}
                    cor={b.cor}
                    textoEscuro={b.textoEscuro}
                    disabled={bloqueado}
                    onClick={() => enviar(b.tipo)}
                  />
                ))}
              </div>
              <span className="eyebrow arb-secao-titulo">Cubos</span>
              <div className="arb-grid">
                {cubos.map((b) => (
                  <ScoringButton
                    key={b.tipo}
                    rotulo={b.rotulo}
                    pontos={b.pontos}
                    cor={b.cor}
                    textoEscuro={b.textoEscuro}
                    disabled={bloqueado}
                    onClick={() => enviar(b.tipo)}
                  />
                ))}
              </div>
            </div>

            {/* Desfazer último — fixo logo abaixo do grid de pontos */}
            <button
              className="btn"
              style={{ width: "100%", marginTop: 14, fontWeight: 600 }}
              onClick={desfazer}
            >
              ↶ Desfazer último
            </button>

            {ultimo && (
              <p className="muted" style={{ marginTop: 12 }}>
                Último evento: <strong>{ultimo}</strong>
              </p>
            )}
          </>
        )}

        {aba === "acoes" && (
          <>
            <div className="card" style={{ marginTop: 8 }}>
              <div className="eyebrow">Túnel derrubado (+25, elimina o robô)</div>
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  marginTop: 8,
                  flexWrap: "wrap",
                }}
              >
                <span className="muted">Robô que derrubou:</span>
                {[1, 2].map((n) => (
                  <button
                    key={n}
                    className="btn utility"
                    style={{
                      background:
                        roboTunel === n ? "var(--primary)" : "var(--surface)",
                      color: roboTunel === n ? "#fff" : "var(--ink)",
                    }}
                    onClick={() => setRoboTunel(n as 1 | 2)}
                  >
                    Robô {n}
                  </button>
                ))}
                <button
                  className="btn"
                  style={{
                    marginLeft: "auto",
                    background: "var(--jogo-tunel)",
                    color: "#fff",
                  }}
                  disabled={bloqueado}
                  onClick={() => enviar("DERRUBOU_TUNEL", { robo: roboTunel })}
                >
                  Registrar túnel
                </button>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button
                className="btn"
                style={{ flex: 1, background: "var(--penalidade)", color: "#fff" }}
                disabled={bloqueado}
                onClick={() => enviar("PENALIDADE")}
              >
                ⚑ Penalidade (−10)
              </button>
              <button
                className="btn"
                style={{
                  flex: 1,
                  background: "var(--desclassificacao)",
                  color: "#fff",
                }}
                disabled={bloqueado}
                onClick={desclassificar}
              >
                ✕ Desclassificar
              </button>
            </div>

            <button
              className="btn"
              style={{ width: "100%", marginTop: 12 }}
              onClick={zerar}
            >
              🧹 Zerar pontuação
            </button>

            <button
              className="btn"
              style={{
                width: "100%",
                marginTop: 12,
                background: "var(--ink)",
                color: "#fff",
              }}
              disabled={statusPartida === "FINALIZADA"}
              onClick={finalizar}
            >
              🏁 Finalizar partida
            </button>

            {desclassificada && (
              <div
                className="card"
                style={{
                  marginTop: 12,
                  background: "var(--desclassificacao)",
                  color: "#fff",
                  textAlign: "center",
                }}
              >
                Equipe DESCLASSIFICADA nesta partida — pontuação zera no ranking.
              </div>
            )}
            {statusPartida === "FINALIZADA" && (
              <div className="card" style={{ marginTop: 12, textAlign: "center" }}>
                Partida finalizada. Use <strong>Trocar</strong> para arbitrar outra.
              </div>
            )}
          </>
        )}

        {aba === "historico" && (
          <div className="card" style={{ marginTop: 8 }}>
            {historico.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                Nenhum evento registrado ainda.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 4 }}>
                {historico.map((h) => (
                  <div
                    key={h.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 8px",
                      borderBottom: "1px solid var(--hairline)",
                    }}
                  >
                    <strong style={{ flex: 1 }}>{rotuloEvento(h.tipo)}</strong>
                    <span
                      className="pill"
                      style={{
                        color:
                          h.valor < 0
                            ? "var(--desclassificacao)"
                            : "var(--primary)",
                        borderColor: "currentColor",
                      }}
                    >
                      {sinalPontos(h.valor)}
                    </span>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {h.hora}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {erro && (
          <p style={{ color: "var(--desclassificacao)", marginTop: 12 }}>
            {erro}{" "}
            <button className="btn utility" onClick={() => setErro("")}>
              ok
            </button>
          </p>
        )}
      </div>

      {/* ===== Barra de abas fixa (rodapé) ===== */}
      <nav className="arb-tabbar">
        <button
          className={`arb-tab${aba === "pontuacao" ? " active" : ""}`}
          onClick={() => setAba("pontuacao")}
        >
          <span className="arb-tab-ico">🎯</span>
          Pontuação
        </button>
        <button
          className={`arb-tab${aba === "acoes" ? " active" : ""}`}
          onClick={() => setAba("acoes")}
        >
          <span className="arb-tab-ico">⚠️</span>
          Ações
        </button>
        <button
          className={`arb-tab${aba === "historico" ? " active" : ""}`}
          onClick={() => setAba("historico")}
        >
          <span className="arb-tab-ico">📜</span>
          Histórico ({historico.length})
        </button>
      </nav>
    </div>
  );
}

function RoboStatus({ n, ativo }: { n: number; ativo: boolean }) {
  return (
    <div
      className="card"
      style={{
        flex: 1,
        padding: 12,
        textAlign: "center",
        background: ativo ? "var(--surface)" : "var(--canvas-soft)",
        opacity: ativo ? 1 : 0.6,
      }}
    >
      <div className="eyebrow">Robô {n}</div>
      <strong style={{ color: ativo ? "var(--accent-green)" : "var(--ink-faint)" }}>
        {ativo ? "Ativo" : "Eliminado"}
      </strong>
    </div>
  );
}
