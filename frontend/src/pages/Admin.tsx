import { useEffect, useState, type FormEvent } from "react";
import {
  ajustarPontos,
  atualizarEquipe,
  atualizarPartida,
  criarEquipe,
  criarPartida,
  desfazerUltimo,
  excluirEquipe,
  excluirPartida,
  excluirTodasEquipes,
  excluirTodasPartidas,
  gerarChaveamento,
  listarEquipes,
  listarEventos,
  listarFases,
  listarPartidas,
  zerarPontuacao,
  type Equipe,
  type Evento,
  type Fase,
  type Partida,
} from "../lib/api";
import { horaCurta, rotuloEvento, sinalPontos } from "../lib/rotulos";
import { useNotify } from "../components/Notifications";
import { DropdownMenu, type MenuItem } from "../components/DropdownMenu";

type Aba = "equipes" | "chaveamento" | "partidas" | "controle";

const ABAS: { id: Aba; rotulo: string; icone: string }[] = [
  { id: "equipes", rotulo: "Equipes", icone: "👥" },
  { id: "chaveamento", rotulo: "Chaveamento", icone: "🗂️" },
  { id: "partidas", rotulo: "Partidas", icone: "📋" },
  { id: "controle", rotulo: "Controle", icone: "🎛️" },
];

export function Admin() {
  const { toast, confirmar } = useNotify();
  const [aba, setAba] = useState<Aba>("equipes");
  const [equipes, setEquipes] = useState<Equipe[]>([]);
  const [fases, setFases] = useState<Fase[]>([]);
  const [partidas, setPartidas] = useState<Partida[]>([]);
  const [erro, setErro] = useState("");

  // formulário de nova equipe
  const [nome, setNome] = useState("");
  const [membros, setMembros] = useState<string[]>(["", ""]);

  // edição de equipe
  const [editId, setEditId] = useState<number | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editMembros, setEditMembros] = useState<string[]>([]);

  // nova partida
  const [equipeSel, setEquipeSel] = useState<number | "">("");
  const [faseSel, setFaseSel] = useState("");

  // gerador de chaveamento
  const [numEquipes, setNumEquipes] = useState(16);
  const [incluirClass, setIncluirClass] = useState(true);

  // aba Controle
  const [ctrlId, setCtrlId] = useState<number | "">("");
  const [ctrlEventos, setCtrlEventos] = useState<Evento[]>([]);
  const [ctrlMin, setCtrlMin] = useState(0);
  const [ctrlSeg, setCtrlSeg] = useState(0);
  const [delta, setDelta] = useState(0);
  const [motivo, setMotivo] = useState("");

  async function recarregar() {
    const [eqs, fs, ps] = await Promise.all([
      listarEquipes(),
      listarFases(),
      listarPartidas(),
    ]);
    setEquipes(eqs);
    setFases(fs);
    setPartidas(ps);
    if (!faseSel && fs.length) setFaseSel(fs[0].nome);
  }

  useEffect(() => {
    recarregar().catch((e) => setErro(String(e)));
  }, []);

  function comErro(p: Promise<unknown>, sucesso?: string) {
    p.then(() => {
      recarregar();
      if (sucesso) toast(sucesso, "sucesso");
    }).catch((e) => setErro(String(e)));
  }

  // ---------- Equipes ----------
  function addEquipe(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return;
    comErro(
      criarEquipe(nome, membros).then(() => {
        setNome("");
        setMembros(["", ""]);
      })
    );
  }

  function iniciarEdicao(eq: Equipe) {
    setEditId(eq.id);
    setEditNome(eq.nome);
    setEditMembros(eq.membros.length ? [...eq.membros] : [""]);
  }

  function salvarEdicao() {
    if (editId == null) return;
    comErro(
      atualizarEquipe(editId, { nome: editNome, membros: editMembros }).then(() =>
        setEditId(null)
      )
    );
  }

  async function removerEquipe(eq: Equipe) {
    const ok = await confirmar({
      titulo: `Excluir "${eq.nome}"?`,
      mensagem: "A equipe e todas as suas partidas serão removidas.",
      confirmarLabel: "Excluir",
      perigo: true,
    });
    if (ok) comErro(excluirEquipe(eq.id), "Equipe excluída.");
  }

  async function limparEquipes() {
    if (!equipes.length) return;
    const ok = await confirmar({
      titulo: `Excluir TODAS as ${equipes.length} equipes?`,
      mensagem:
        "Isto também remove todas as partidas e eventos. Esta ação não pode ser desfeita.",
      confirmarLabel: "Excluir todas",
      perigo: true,
    });
    if (ok) comErro(excluirTodasEquipes(), "Todas as equipes foram excluídas.");
  }

  // ---------- Fases (chaveamento) ----------
  async function gerar() {
    const previa = previewChaveamento(numEquipes, incluirClass);
    const ok = await confirmar({
      titulo: "Gerar chaveamento?",
      mensagem: `Isto substitui TODAS as fases atuais por:\n\n${previa.join(
        " → "
      )}\n\nAs partidas já criadas mantêm o rótulo de fase.`,
      confirmarLabel: "Gerar",
      perigo: true,
    });
    if (ok) comErro(gerarChaveamento(numEquipes, incluirClass), "Chaveamento gerado.");
  }

  // ---------- Partidas ----------
  function addPartida(e: FormEvent) {
    e.preventDefault();
    if (equipeSel === "" || !faseSel) return;
    comErro(criarPartida(Number(equipeSel), faseSel));
  }

  function mudarStatus(p: Partida, status: string) {
    comErro(atualizarPartida(p.id, { status }));
  }

  async function removerPartida(p: Partida) {
    const ok = await confirmar({
      titulo: `Excluir a partida #${p.id}?`,
      mensagem: "Os eventos dessa partida também serão removidos.",
      confirmarLabel: "Excluir",
      perigo: true,
    });
    if (ok) comErro(excluirPartida(p.id), "Partida excluída.");
  }

  async function limparPartidas() {
    if (!partidas.length) return;
    const ok = await confirmar({
      titulo: `Excluir TODAS as ${partidas.length} partidas?`,
      mensagem:
        "Os eventos serão removidos; as equipes são preservadas. Esta ação não pode ser desfeita.",
      confirmarLabel: "Excluir todas",
      perigo: true,
    });
    if (ok) comErro(excluirTodasPartidas(), "Todas as partidas foram excluídas.");
  }

  // ---------- Controle (correção de partidas) ----------
  const ctrlPartida =
    ctrlId === "" ? null : partidas.find((p) => p.id === ctrlId) ?? null;

  async function carregarControle(id: number) {
    setCtrlId(id);
    const p = partidas.find((x) => x.id === id);
    if (p) {
      setCtrlMin(Math.floor(p.tempo_decorrido_ms / 60000));
      setCtrlSeg(Math.floor((p.tempo_decorrido_ms % 60000) / 1000));
    }
    try {
      setCtrlEventos(await listarEventos(id));
    } catch (e) {
      setErro(String(e));
    }
  }

  // Recarrega partidas + eventos da partida em foco (após uma correção).
  function aplicarControle(p: Promise<unknown>) {
    p.then(async () => {
      await recarregar();
      if (ctrlId !== "") setCtrlEventos(await listarEventos(ctrlId));
    }).catch((e) => setErro(String(e)));
  }

  function salvarTempo() {
    if (!ctrlPartida) return;
    const ms = (ctrlMin * 60 + ctrlSeg) * 1000;
    aplicarControle(atualizarPartida(ctrlPartida.id, { tempo_decorrido_ms: ms }));
  }

  function toggleRobo(qual: 1 | 2) {
    if (!ctrlPartida) return;
    const body =
      qual === 1
        ? { robo1_ativo: !ctrlPartida.robo1_ativo }
        : { robo2_ativo: !ctrlPartida.robo2_ativo };
    aplicarControle(atualizarPartida(ctrlPartida.id, body));
  }

  function ctrlMudarStatus(status: string) {
    if (!ctrlPartida) return;
    aplicarControle(atualizarPartida(ctrlPartida.id, { status }));
  }

  function aplicarAjuste(e: FormEvent) {
    e.preventDefault();
    if (!ctrlPartida || !delta || !motivo.trim()) return;
    aplicarControle(
      ajustarPontos(ctrlPartida.id, delta, motivo.trim()).then(() => {
        setDelta(0);
        setMotivo("");
      })
    );
  }

  function ctrlDesfazer() {
    if (!ctrlPartida) return;
    aplicarControle(desfazerUltimo(ctrlPartida.id));
  }

  async function ctrlZerar() {
    if (!ctrlPartida) return;
    const ok = await confirmar({
      titulo: "Zerar pontuação desta partida?",
      mensagem:
        "Cada evento será estornado (o histórico é mantido). Esta ação é difícil de reverter.",
      confirmarLabel: "Zerar tudo",
      perigo: true,
    });
    if (ok) aplicarControle(zerarPontuacao(ctrlPartida.id));
  }

  const fasesOrdenadas = [...fases].sort((a, b) => a.ordem - b.ordem);
  const ctrlTotal = ctrlEventos.reduce((s, ev) => s + ev.valor_calculado, 0);

  return (
    <div className="container">
      <h1>Organização</h1>
      <p className="muted">
        Cadastro das duplas, gestão do chaveamento, partidas e controle total da
        arbitragem.
      </p>
      {erro && (
        <div
          className="card"
          style={{ borderColor: "var(--desclassificacao)", marginBottom: 12 }}
        >
          {erro}{" "}
          <button className="btn utility" onClick={() => setErro("")}>
            ok
          </button>
        </div>
      )}

      <div className="admin-layout">
        <nav className="admin-sidebar">
          {ABAS.map((a) => (
            <button
              key={a.id}
              className={`admin-nav-item${aba === a.id ? " active" : ""}`}
              onClick={() => setAba(a.id)}
            >
              <span aria-hidden>{a.icone}</span>
              {a.rotulo}
            </button>
          ))}
        </nav>

        <section className="admin-content">
          {aba === "equipes" && (
            <>
              <form
                className="card elevated"
                onSubmit={addEquipe}
                style={{ marginBottom: 16, maxWidth: 460 }}
              >
                <h3>Nova equipe</h3>
                <label className="eyebrow">Nome da equipe</label>
                <input
                  className="input"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Equipe 18"
                />
                <MembrosFields membros={membros} setMembros={setMembros} />
                <button className="btn primary" style={{ marginTop: 12 }}>
                  Cadastrar equipe
                </button>
              </form>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <h2 style={{ margin: 0 }}>
                  Equipes <span className="muted">({equipes.length})</span>
                </h2>
                <button
                  className="btn utility"
                  style={{
                    marginLeft: "auto",
                    color: "var(--desclassificacao)",
                  }}
                  disabled={!equipes.length}
                  onClick={limparEquipes}
                >
                  Excluir todas
                </button>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                  gap: 10,
                }}
              >
                {equipes.map((eq) =>
                  editId === eq.id ? (
                    <div key={eq.id} className="card elevated">
                      <label className="eyebrow">Nome</label>
                      <input
                        className="input"
                        value={editNome}
                        onChange={(e) => setEditNome(e.target.value)}
                      />
                      <MembrosFields
                        membros={editMembros}
                        setMembros={setEditMembros}
                      />
                      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                        <button
                          className="btn primary utility"
                          onClick={salvarEdicao}
                        >
                          Salvar
                        </button>
                        <button
                          className="btn utility"
                          onClick={() => setEditId(null)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div key={eq.id} className="card">
                      <strong>{eq.nome}</strong>
                      <ul
                        style={{
                          margin: "6px 0 10px",
                          paddingLeft: 18,
                          fontSize: 13,
                        }}
                      >
                        {eq.membros.length ? (
                          eq.membros.map((m, i) => <li key={i}>{m}</li>)
                        ) : (
                          <li className="muted">sem integrantes</li>
                        )}
                      </ul>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          className="btn utility"
                          onClick={() => iniciarEdicao(eq)}
                        >
                          Editar
                        </button>
                        <button
                          className="btn utility"
                          style={{ color: "var(--desclassificacao)" }}
                          onClick={() => removerEquipe(eq)}
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            </>
          )}

          {aba === "chaveamento" && (
            <>
              <h2 style={{ marginTop: 0 }}>Chaveamento</h2>
              <p className="muted" style={{ marginTop: -8 }}>
                Gere a escada de fases pelo nº de equipes na eliminatória. A
                visualização abaixo reflete o estado atual do torneio.
              </p>

              <div
                className="card elevated"
                style={{
                  display: "flex",
                  alignItems: "flex-end",
                  gap: 12,
                  flexWrap: "wrap",
                  marginBottom: 12,
                }}
              >
                <div>
                  <label className="eyebrow">Equipes na eliminatória</label>
                  <select
                    className="input"
                    value={numEquipes}
                    onChange={(e) => setNumEquipes(Number(e.target.value))}
                  >
                    {[2, 4, 8, 16].map((n) => (
                      <option key={n} value={n}>
                        {n} equipes
                      </option>
                    ))}
                  </select>
                </div>
                <label
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <input
                    type="checkbox"
                    checked={incluirClass}
                    onChange={(e) => setIncluirClass(e.target.checked)}
                  />
                  Incluir Classificatória
                </label>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <span className="eyebrow">Prévia</span>
                  <div
                    style={{
                      display: "flex",
                      gap: 6,
                      flexWrap: "wrap",
                      marginTop: 4,
                    }}
                  >
                    {previewChaveamento(numEquipes, incluirClass).map(
                      (nome, i) => (
                        <span key={nome} className="pill">
                          {i + 1}. {nome}
                        </span>
                      )
                    )}
                  </div>
                </div>
                <button className="btn primary" onClick={gerar}>
                  Gerar chaveamento
                </button>
              </div>

              <div className="card">
                <span className="eyebrow">Estado do torneio</span>
                {fasesOrdenadas.length === 0 ? (
                  <p className="muted" style={{ margin: "8px 0 0" }}>
                    Nenhuma fase cadastrada ainda. Gere o chaveamento acima.
                  </p>
                ) : (
                  <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                    {fasesOrdenadas.map((f, i) => {
                      const n = partidas.filter((p) => p.fase === f.nome).length;
                      return (
                        <div
                          key={f.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <span
                            className="pill"
                            style={{ minWidth: 28, textAlign: "center" }}
                          >
                            {i + 1}
                          </span>
                          <strong style={{ flex: 1 }}>{f.nome}</strong>
                          <span className="muted">
                            {n} {n === 1 ? "partida" : "partidas"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {aba === "partidas" && (
            <>
              <form
                className="card elevated"
                onSubmit={addPartida}
                style={{ marginBottom: 16, maxWidth: 460 }}
              >
                <h3>Nova partida</h3>
                <label className="eyebrow">Equipe</label>
                <select
                  className="input"
                  value={equipeSel}
                  onChange={(e) =>
                    setEquipeSel(e.target.value ? Number(e.target.value) : "")
                  }
                >
                  <option value="">Selecione…</option>
                  {equipes.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.nome}
                    </option>
                  ))}
                </select>
                <label
                  className="eyebrow"
                  style={{ marginTop: 8, display: "block" }}
                >
                  Fase
                </label>
                <select
                  className="input"
                  value={faseSel}
                  onChange={(e) => setFaseSel(e.target.value)}
                >
                  {fasesOrdenadas.map((f) => (
                    <option key={f.id} value={f.nome}>
                      {f.nome}
                    </option>
                  ))}
                </select>
                <button className="btn primary" style={{ marginTop: 12 }}>
                  Criar partida
                </button>
              </form>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <h2 style={{ margin: 0 }}>
                  Partidas <span className="muted">({partidas.length})</span>
                </h2>
                <button
                  className="btn utility"
                  style={{
                    marginLeft: "auto",
                    color: "var(--desclassificacao)",
                  }}
                  disabled={!partidas.length}
                  onClick={limparPartidas}
                >
                  Excluir todas
                </button>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ textAlign: "left", color: "var(--ink-muted)" }}>
                    <th style={{ padding: 8 }}>#</th>
                    <th style={{ padding: 8 }}>Equipe</th>
                    <th style={{ padding: 8 }}>Fase</th>
                    <th style={{ padding: 8 }}>Status</th>
                    <th style={{ padding: 8 }}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {partidas.map((p) => {
                    // Ação principal pelo status; o resto vai no menu ⋮.
                    const ehControlar =
                      p.status === "FINALIZADA" ||
                      p.status === "DESCLASSIFICADA";
                    const controlar = () => {
                      setAba("controle");
                      carregarControle(p.id);
                    };
                    const arbitrar = () =>
                      window.location.assign(`/arbitro/${p.id}`);
                    const itens: MenuItem[] = [
                      { rotulo: "Agendar", onClick: () => mudarStatus(p, "AGENDADA") },
                      {
                        rotulo: "Iniciar (em andamento)",
                        onClick: () => mudarStatus(p, "EM_ANDAMENTO"),
                      },
                      {
                        rotulo: "Finalizar",
                        onClick: () => mudarStatus(p, "FINALIZADA"),
                      },
                      ehControlar
                        ? { rotulo: "Arbitrar →", onClick: arbitrar }
                        : { rotulo: "Controlar", onClick: controlar },
                      {
                        rotulo: "Excluir",
                        onClick: () => removerPartida(p),
                        perigo: true,
                      },
                    ];
                    return (
                      <tr
                        key={p.id}
                        style={{ borderTop: "1px solid var(--hairline)" }}
                      >
                        <td style={{ padding: 8 }}>{p.id}</td>
                        <td style={{ padding: 8 }}>
                          {p.equipe_nome ?? p.equipe_id}
                        </td>
                        <td style={{ padding: 8 }}>
                          <span className="pill">{p.fase}</span>
                        </td>
                        <td style={{ padding: 8 }}>
                          <StatusPill status={p.status} />
                        </td>
                        <td style={{ padding: 8 }}>
                          <div
                            style={{
                              display: "flex",
                              gap: 6,
                              alignItems: "center",
                              justifyContent: "flex-end",
                            }}
                          >
                            {ehControlar ? (
                              <button className="btn utility" onClick={controlar}>
                                Controlar
                              </button>
                            ) : (
                              <a
                                className="btn utility"
                                href={`/arbitro/${p.id}`}
                              >
                                Arbitrar →
                              </a>
                            )}
                            <DropdownMenu itens={itens} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}

          {aba === "controle" && (
            <>
              <h2 style={{ marginTop: 0 }}>Controle da partida</h2>
              <p className="muted" style={{ marginTop: -8 }}>
                Corrija tempo, status, robôs e pontuação de qualquer partida. O
                ajuste de pontos é registrado como evento auditável (log
                imutável) e o telão atualiza em tempo real.
              </p>

              <div style={{ maxWidth: 360, marginBottom: 16 }}>
                <label className="eyebrow">Partida</label>
                <select
                  className="input"
                  value={ctrlId}
                  onChange={(e) =>
                    e.target.value
                      ? carregarControle(Number(e.target.value))
                      : setCtrlId("")
                  }
                >
                  <option value="">Selecione…</option>
                  {partidas.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.id} — {p.equipe_nome ?? p.equipe_id} ({p.fase})
                    </option>
                  ))}
                </select>
              </div>

              {ctrlPartida && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 16,
                    alignItems: "start",
                  }}
                >
                  {/* Tempo + robôs + status */}
                  <div className="card elevated">
                    <h3>Tempo & robôs</h3>
                    <label className="eyebrow">Tempo decorrido (mm:ss)</label>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input
                        className="input"
                        type="number"
                        min={0}
                        style={{ width: 80 }}
                        value={ctrlMin}
                        onChange={(e) => setCtrlMin(Number(e.target.value) || 0)}
                      />
                      <span>:</span>
                      <input
                        className="input"
                        type="number"
                        min={0}
                        max={59}
                        style={{ width: 80 }}
                        value={ctrlSeg}
                        onChange={(e) => setCtrlSeg(Number(e.target.value) || 0)}
                      />
                      <button className="btn primary utility" onClick={salvarTempo}>
                        Salvar tempo
                      </button>
                    </div>

                    <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                      <button
                        className="btn utility"
                        style={{
                          color: ctrlPartida.robo1_ativo
                            ? "var(--accent-green)"
                            : "var(--desclassificacao)",
                          borderColor: "currentColor",
                        }}
                        onClick={() => toggleRobo(1)}
                      >
                        Robô 1: {ctrlPartida.robo1_ativo ? "ativo" : "eliminado"}
                      </button>
                      <button
                        className="btn utility"
                        style={{
                          color: ctrlPartida.robo2_ativo
                            ? "var(--accent-green)"
                            : "var(--desclassificacao)",
                          borderColor: "currentColor",
                        }}
                        onClick={() => toggleRobo(2)}
                      >
                        Robô 2: {ctrlPartida.robo2_ativo ? "ativo" : "eliminado"}
                      </button>
                    </div>

                    <label
                      className="eyebrow"
                      style={{ display: "block", marginTop: 14 }}
                    >
                      Status
                    </label>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {["AGENDADA", "EM_ANDAMENTO", "FINALIZADA", "DESCLASSIFICADA"].map(
                        (s) => (
                          <button
                            key={s}
                            className="btn utility"
                            style={
                              ctrlPartida.status === s
                                ? {
                                    background: "var(--primary)",
                                    color: "var(--on-primary)",
                                    borderColor: "transparent",
                                  }
                                : undefined
                            }
                            onClick={() => ctrlMudarStatus(s)}
                          >
                            {s}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Ajuste de pontos */}
                  <form className="card elevated" onSubmit={aplicarAjuste}>
                    <h3>Ajuste de pontos</h3>
                    <p className="muted" style={{ marginTop: -4 }}>
                      Pontuação registrada: <strong>{ctrlTotal}</strong>
                    </p>
                    <label className="eyebrow">Delta (+/−)</label>
                    <input
                      className="input"
                      type="number"
                      value={delta}
                      onChange={(e) => setDelta(Number(e.target.value) || 0)}
                      placeholder="ex.: -20"
                    />
                    <label
                      className="eyebrow"
                      style={{ display: "block", marginTop: 8 }}
                    >
                      Motivo
                    </label>
                    <input
                      className="input"
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      placeholder="Justificativa do ajuste"
                    />
                    <button
                      className="btn primary"
                      style={{ marginTop: 12 }}
                      disabled={!delta || !motivo.trim()}
                    >
                      Aplicar ajuste
                    </button>

                    <div className="eyebrow" style={{ marginTop: 16 }}>
                      Correções (estorno)
                    </div>
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn utility"
                        style={{ flex: 1 }}
                        onClick={ctrlDesfazer}
                      >
                        ↶ Desfazer último
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{ flex: 1, background: "var(--penalidade)", color: "#fff" }}
                        onClick={ctrlZerar}
                      >
                        🧹 Zerar pontuação
                      </button>
                    </div>
                  </form>

                  {/* Histórico */}
                  <div className="card" style={{ gridColumn: "1 / -1" }}>
                    <h3>Histórico de eventos</h3>
                    {ctrlEventos.length === 0 ? (
                      <p className="muted">Sem eventos ainda.</p>
                    ) : (
                      <div style={{ display: "grid", gap: 6 }}>
                        {ctrlEventos.map((ev) => (
                          <div
                            key={ev.id}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              borderTop: "1px solid var(--hairline)",
                              paddingTop: 6,
                            }}
                          >
                            <span className="muted" style={{ fontSize: 12 }}>
                              {horaCurta(ev.timestamp)}
                            </span>
                            <strong style={{ flex: 1 }}>
                              {rotuloEvento(ev.tipo_evento)}
                              {ev.motivo ? (
                                <span className="muted"> — {ev.motivo}</span>
                              ) : null}
                            </strong>
                            <span
                              style={{
                                color:
                                  ev.valor_calculado < 0
                                    ? "var(--desclassificacao)"
                                    : "var(--accent-green)",
                              }}
                            >
                              {sinalPontos(ev.valor_calculado)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

// Escada de fases pelo nº de equipes (espelha _escada_fases do backend).
const NOME_POR_TAMANHO: Record<number, string> = {
  16: "Oitavas de final",
  8: "Quartas de final",
  4: "Semifinal",
  2: "Final",
};

function previewChaveamento(
  numEquipes: number,
  incluirClassificatoria: boolean
): string[] {
  const fases: string[] = [];
  for (let n = numEquipes; n >= 2; n = Math.floor(n / 2)) {
    if (NOME_POR_TAMANHO[n]) fases.push(NOME_POR_TAMANHO[n]);
  }
  return incluirClassificatoria ? ["Classificatória", ...fases] : fases;
}

// Campos de integrantes: nº ajustável + um campo por integrante.
function MembrosFields({
  membros,
  setMembros,
}: {
  membros: string[];
  setMembros: (m: string[]) => void;
}) {
  function setQtd(q: number) {
    const alvo = Math.max(1, Math.min(10, q || 1));
    const arr = [...membros];
    while (arr.length < alvo) arr.push("");
    arr.length = alvo;
    setMembros(arr);
  }
  return (
    <div style={{ marginTop: 8 }}>
      <label className="eyebrow">Nº de integrantes</label>
      <input
        className="input"
        type="number"
        min={1}
        max={10}
        value={membros.length}
        onChange={(e) => setQtd(Number(e.target.value))}
      />
      {membros.map((m, i) => (
        <div key={i} style={{ marginTop: 6 }}>
          <label className="eyebrow">Integrante {i + 1}</label>
          <input
            className="input"
            value={m}
            placeholder={`Nome do integrante ${i + 1}`}
            onChange={(e) => {
              const a = [...membros];
              a[i] = e.target.value;
              setMembros(a);
            }}
          />
        </div>
      ))}
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const cor: Record<string, string> = {
    AGENDADA: "var(--ink-muted)",
    EM_ANDAMENTO: "var(--accent-green)",
    FINALIZADA: "var(--primary)",
    DESCLASSIFICADA: "var(--desclassificacao)",
  };
  return (
    <span
      className="pill"
      style={{ color: cor[status] ?? "var(--ink)", borderColor: "currentColor" }}
    >
      {status}
    </span>
  );
}
