"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { salvarVeiculo, sair } from "@/app/acoes";
import {
  calcular,
  META_DISPONIBILIDADE,
  ORDEM_FROTAS,
  custoAcumulado,
  diasTotaisMes,
  serieReal,
  serieSimulada,
  simular,
  variacao,
  type Gabarito,
  type RegistroDia,
  type Status,
  type Veiculo,
} from "@/lib/frota";

// ---------- formatação ----------

const ROTULO: Record<Status, string> = {
  DISPONIVEL: "Disponível",
  INDISPONIVEL: "Indisponível",
  "SEM RETORNO": "Sem retorno",
  INATIVO: "Inativo",
  "SEM INFO": "Sem status",
};
const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct = (n: number | null, casas = 1) =>
  n === null ? "—" : `${(n * 100).toFixed(casas).replace(".", ",")}%`;
const dataBR = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");
const dataCurta = (iso: string | null) => {
  if (!iso) return "—";
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
};
const capitalizar = (s: string) => s.toLowerCase().replace(/(^|\s|-)\S/g, (c) => c.toUpperCase());

// ---------- tema (claro/escuro) guardado no navegador ----------

type Tema = "dark" | "light";
const temaStore = {
  get(): Tema {
    try {
      return localStorage.getItem("frota-tema") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  },
  set(t: Tema) {
    try {
      localStorage.setItem("frota-tema", t);
    } catch {}
    window.dispatchEvent(new Event("frota-tema"));
  },
  subscribe(cb: () => void) {
    window.addEventListener("frota-tema", cb);
    return () => window.removeEventListener("frota-tema", cb);
  },
};

// ---------- páginas (camadas do menu) ----------

type Pagina = "visao" | "parados" | "vencidos" | "frota" | "disponibilidade" | "paradas" | "evolucao";
const PAGINAS: Record<Pagina, { titulo: string; grupo?: "Relatório" | "Gráficos" }> = {
  visao: { titulo: "Visão geral" },
  parados: { titulo: "Veículos parados", grupo: "Relatório" },
  vencidos: { titulo: "Previsão vencida", grupo: "Relatório" },
  frota: { titulo: "Frota completa", grupo: "Relatório" },
  disponibilidade: { titulo: "Disponibilidade", grupo: "Gráficos" },
  paradas: { titulo: "Paradas e reparos", grupo: "Gráficos" },
  evolucao: { titulo: "Evolução", grupo: "Gráficos" },
};
const paginaDoHash = (): Pagina => {
  const h = window.location.hash.slice(1);
  return h in PAGINAS ? (h as Pagina) : "visao";
};
const assinarHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

// ---------- componente principal ----------

export default function Dashboard({
  veiculos,
  lidoEm,
  erro,
  estatico = false,
  usuario = null,
  historico = [],
  gabarito = null,
}: {
  veiculos: Veiculo[];
  lidoEm: string;
  erro?: string;
  /** true na prévia publicada: dados congelados, sem atualização automática */
  estatico?: boolean;
  usuario?: { nome: string; email: string; papel: "admin" | "editor" | "leitor"; local?: boolean } | null;
  /** fotos diárias guardadas no banco (para setas e evolução) */
  historico?: RegistroDia[];
  /** listas da aba GABARITO (formulário de edição) */
  gabarito?: Gabarito | null;
}) {
  const router = useRouter();
  const hoje = lidoEm.slice(0, 10);

  // sem aba CONTROLE DIÁRIO ninguém tem status (só os desmobilizados viram "inativo")
  const planilhaSemStatus = veiculos.length > 0 && !veiculos.some((v) => v.status === "DISPONIVEL" || v.status === "INDISPONIVEL" || v.status === "SEM RETORNO");
  const [demo, setDemo] = useState(planilhaSemStatus);
  const [cliente, setCliente] = useState("TODOS");
  const [grupo, setGrupo] = useState("TODOS");
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  // página atual fica no endereço (#parados, #evolucao…) para dar para mandar o link direto
  const pagina = useSyncExternalStore(assinarHash, paginaDoHash, () => "visao" as Pagina);
  const [menuAberto, setMenuAberto] = useState(false);
  const [abertos, setAbertos] = useState({ Relatório: true, Gráficos: true });

  const tema = useSyncExternalStore(temaStore.subscribe, temaStore.get, () => "dark" as Tema);
  useEffect(() => {
    document.documentElement.dataset.theme = tema;
  }, [tema]);

  const ir = (p: Pagina) => {
    setMenuAberto(false);
    try {
      history.replaceState(null, "", p === "visao" ? location.pathname + location.search : `#${p}`);
    } catch {
      location.hash = p;
    }
    window.dispatchEvent(new Event("hashchange"));
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (estatico) return;
    const t = setInterval(() => router.refresh(), 120_000);
    return () => clearInterval(t);
  }, [router, estatico]);

  const base = useMemo(() => (demo ? simular(veiculos, hoje) : veiculos), [demo, veiculos, hoje]);
  const clientes = useMemo(() => {
    const pos = (c: string) => (ORDEM_FROTAS.indexOf(c) + 99) % 99;
    return [...new Set(veiculos.map((v) => v.cliente))].sort((a, b) => pos(a) - pos(b) || a.localeCompare(b));
  }, [veiculos]);
  const grupos = useMemo(() => [...new Set(veiculos.map((v) => v.grupo))].sort(), [veiculos]);
  const tamanhoFrota = useMemo(() => {
    const t: Record<string, number> = { TODOS: veiculos.length };
    for (const v of veiculos) t[v.cliente] = (t[v.cliente] ?? 0) + 1;
    return t;
  }, [veiculos]);
  const rotuloFrota = (c: string) => (c === "TODOS" ? "Frota completa" : c === "Obras menores" ? c : `Frota ${c}`);
  const nomeFrota = rotuloFrota(cliente);

  const filtrados = useMemo(
    () =>
      base.filter(
        (v) =>
          (cliente === "TODOS" || v.cliente === cliente) &&
          (grupo === "TODOS" || v.grupo === grupo) &&
          (!busca || v.placa.includes(busca.toUpperCase().replace(/[^A-Z0-9]/g, ""))),
      ),
    [base, cliente, grupo, busca],
  );

  const m = useMemo(() => calcular(filtrados, hoje), [filtrados, hoje]);
  const veiculoAberto = selecionado ? base.find((v) => v.placa === selecionado) : null;
  const ativos = m.total - m.inativos - m.semInfo;
  const parados = m.indisponiveis + m.semRetorno;
  const serie = useMemo(
    () =>
      demo
        ? serieSimulada(m.disponibilidade, ativos, hoje)
        : serieReal(historico, new Set(filtrados.map((v) => v.placa)), hoje, m.disponibilidade, parados),
    [demo, m.disponibilidade, ativos, hoje, historico, filtrados, parados],
  );
  const tend = { disp1: variacao(serie, 1, "pct"), disp7: variacao(serie, 7, "pct"), par1: variacao(serie, 1, "parados") };
  const podeEditar = Boolean(usuario) && usuario?.papel !== "leitor";
  const quemPaga = Object.entries(
    m.parados.reduce<Record<string, number>>((acc, v) => {
      if (v.valor) acc[v.responsabilidadeCusto || "NÃO INFORMADO"] = (acc[v.responsabilidadeCusto || "NÃO INFORMADO"] ?? 0) + v.valor;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const naMeta = m.disponibilidade !== null && m.disponibilidade >= META_DISPONIBILIDADE;
  const vencidos = m.parados.filter((p) => p.atrasado);
  const info = PAGINAS[pagina];

  const dataExtenso = new Date(lidoEm).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const horaLeitura = new Date(lidoEm).toLocaleString("pt-BR", estatico
    ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }
    : { hour: "2-digit", minute: "2-digit" });

  // ---------- blocos reutilizados ----------

  const tabelaParados = (lista: typeof m.parados, vazio: string) =>
    lista.length === 0 ? (
      <p className="empty">{vazio}</p>
    ) : (
      <div className="scroll">
        <table className="report stack">
          <thead>
            <tr>
              <th>Placa</th>
              <th>Veículo</th>
              <th>Contrato</th>
              <th>Defeito</th>
              <th>Etapa</th>
              <th className="num">Parado há</th>
              <th>Previsão</th>
              <th className="num">Custo parado</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((v) => (
              <tr key={v.placa} onClick={() => setSelecionado(v.placa)}>
                <td data-l="Placa"><span className="plate">{v.placa}</span></td>
                <td data-l="Veículo">{v.grupo}</td>
                <td data-l="Contrato">{v.cliente}</td>
                <td data-l="Defeito">{v.item ? capitalizar(v.item) : "—"}</td>
                <td data-l="Etapa">{v.statusProcesso ? capitalizar(v.statusProcesso) : "—"}</td>
                <td data-l="Parado há" className="num">
                  {v.diasParado === null ? "—" : <span className={v.diasParado >= 10 ? "red strong" : v.diasParado >= 5 ? "orange strong" : ""}>{v.diasParado} dias</span>}
                </td>
                <td data-l="Previsão" className={v.atrasado ? "red strong" : ""}>{dataCurta(v.previsaoSaida)}</td>
                <td data-l="Custo parado" className="num" title={v.custoDia ? `${brl(v.custoDia)} por dia` : undefined}>
                  {v.custoAcumulado ? brl(v.custoAcumulado) : v.custoDia ? `${brl(v.custoDia)}/dia` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  const graficoContrato = (
    <article className="panel">
      <h3>Disponibilidade por contrato</h3>
      <Barras
        itens={m.porCliente.map((c) => ({ nome: c.nome, valor: c.pct ?? 0, texto: pct(c.pct, 0), sub: `${c.disponivel}/${c.total}` }))}
        max={1}
        meta={META_DISPONIBILIDADE}
      />
    </article>
  );
  const graficoTipo = (
    <article className="panel">
      <h3>Disponibilidade por tipo de veículo</h3>
      <Barras
        itens={m.porGrupo.map((g) => ({ nome: g.nome, valor: g.pct ?? 0, texto: pct(g.pct, 0), sub: `${g.disponivel}/${g.total}` }))}
        max={1}
        meta={META_DISPONIBILIDADE}
      />
    </article>
  );
  const graficoMotivos = (
    <article className="panel">
      <h3>Motivos das paradas</h3>
      {m.porSistema.length ? (
        <Barras
          itens={m.porSistema.slice(0, 8).map((s) => ({ nome: capitalizar(s.nome), valor: s.qtd, texto: String(s.qtd), sub: s.qtd === 1 ? "veículo" : "veículos" }))}
          max={m.porSistema[0].qtd}
        />
      ) : (
        <p className="empty">Sem paradas com defeito informado.</p>
      )}
    </article>
  );
  const graficoEtapas = (
    <article className="panel">
      <h3>Andamento dos reparos</h3>
      <ol className="steps">
        {m.etapas.map((e, i) => (
          <li key={e.nome}>
            <span className="step-n">{i + 1}</span>
            <span className="step-name">{capitalizar(e.nome)}</span>
            <b>{e.qtd}</b>
            <span className="muted">{e.valor ? brl(e.valor) : "—"}</span>
          </li>
        ))}
      </ol>
    </article>
  );
  const graficoFornecedor = (
    <article className="panel">
      <h3>Gastos por fornecedor</h3>
      {m.porFornecedor.length ? (
        <Barras
          itens={m.porFornecedor.slice(0, 6).map((f) => ({ nome: capitalizar(f.nome), valor: f.valor, texto: brl(f.valor), sub: `${f.qtd} veíc.` }))}
          max={m.porFornecedor[0].valor}
          larga
        />
      ) : (
        <p className="empty">Sem valores lançados.</p>
      )}
    </article>
  );
  const graficoEvolucao = (
    <article className="panel wide">
      <h3>
        Disponibilidade nos últimos 30 dias
        {demo && <span className="tag">simulação</span>}
      </h3>
      {serie.length > 1 ? (
        <div className="line-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={serie} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="dia" tickFormatter={(d) => dataCurta(String(d))} tick={{ fill: "var(--muted)", fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={36} />
              <YAxis domain={[0.7, 1]} ticks={[0.7, 0.8, 0.9, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} tick={{ fill: "var(--muted)", fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
              <ReferenceLine y={META_DISPONIBILIDADE} stroke="var(--text)" strokeOpacity={0.35} strokeDasharray="4 4" />
              <Tooltip
                cursor={{ stroke: "var(--border)" }}
                content={({ active, payload }) =>
                  active && payload?.[0] ? (
                    <div className="tip">
                      {dataBR(String(payload[0].payload.dia))} · <b>{pct(Number(payload[0].value))}</b>
                    </div>
                  ) : null
                }
              />
              <Line isAnimationActive={false} type="monotone" dataKey="pct" stroke="var(--orange)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: "var(--orange)" }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="empty">A evolução começa a ser desenhada a partir do primeiro dia de registro automático.</p>
      )}
    </article>
  );

  const corStatus: Record<Status, string> = {
    DISPONIVEL: "var(--text)",
    INDISPONIVEL: "var(--orange)",
    "SEM RETORNO": "#ffb27a",
    INATIVO: "var(--muted)",
    "SEM INFO": "var(--track)",
  };
  const graficoVelocimetro = (
    <article className="panel">
      <h3>Disponibilidade geral</h3>
      <Velocimetro valor={m.disponibilidade} meta={META_DISPONIBILIDADE} />
      <div className="trend-row">
        {tend.disp1 !== null && <Seta v={tend.disp1} pp texto="vs ontem" />}
        {tend.disp7 !== null && <Seta v={tend.disp7} pp texto="em 7 dias" />}
        {tend.disp1 === null && tend.disp7 === null && <span className="muted small">As setas de tendência aparecem a partir do 2º dia de registro.</span>}
      </div>
    </article>
  );
  const graficoSituacao = (
    <article className="panel">
      <h3>Situação da frota</h3>
      <Rosca
        centro={String(m.total)}
        centroSub="veículos"
        itens={(["DISPONIVEL", "INDISPONIVEL", "SEM RETORNO", "INATIVO", "SEM INFO"] as Status[])
          .map((st) => ({ nome: ROTULO[st], valor: filtrados.filter((v) => v.status === st).length, cor: corStatus[st] }))
          .filter((i) => i.valor > 0)}
      />
    </article>
  );
  const PALETA = ["#ff7a00", "#e3262b", "#ffb27a", "#b34700", "#ff9a3c", "#8f8f8f", "#5a5a5a"];
  const graficoMotivosPizza = (
    <article className="panel">
      <h3>Motivos das paradas</h3>
      {m.porSistema.length ? (
        <Rosca
          centro={String(m.parados.length)}
          centroSub="parados"
          itens={m.porSistema.slice(0, 7).map((s, i) => ({ nome: capitalizar(s.nome), valor: s.qtd, cor: PALETA[i % PALETA.length] }))}
        />
      ) : (
        <p className="empty">Sem paradas com defeito informado.</p>
      )}
    </article>
  );
  const graficoQuemPaga = (
    <article className="panel">
      <h3>Quem paga os reparos</h3>
      {quemPaga.length ? (
        <Rosca
          centro={brl(m.custoAberto)}
          centroSub="em aberto"
          moeda
          itens={quemPaga.map(([nome, valor], i) => ({ nome: capitalizar(nome), valor, cor: PALETA[i % PALETA.length] }))}
        />
      ) : (
        <p className="empty">Sem valores lançados.</p>
      )}
    </article>
  );
  const graficoCustoContrato = (
    <article className="panel">
      <h3>Custo de oportunidade por frota</h3>
      {m.custoPorContrato.length ? (
        <Barras
          itens={m.custoPorContrato.map((c) => ({ nome: c.nome, valor: c.dia, texto: `${brl(c.dia)}/dia`, sub: `${c.qtd} parado${c.qtd === 1 ? "" : "s"}` }))}
          max={m.custoPorContrato[0].dia}
          larga
        />
      ) : (
        <p className="empty">Nenhum veículo parado.</p>
      )}
      <p className="muted small" style={{ marginTop: 12 }}>
        Locação mensal ÷ {diasTotaisMes(hoje)} dias de trabalho no mês (dia útil = 1, sábado = ½).
      </p>
    </article>
  );
  const graficoParadosDia = (
    <article className="panel wide">
      <h3>
        Veículos parados por dia
        {demo && <span className="tag">simulação</span>}
      </h3>
      {serie.length > 1 ? (
        <div className="line-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={serie} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="dia" tickFormatter={(d) => dataCurta(String(d))} tick={{ fill: "var(--muted)", fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={36} />
              <YAxis allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 12 }} axisLine={false} tickLine={false} width={36} />
              <Tooltip
                cursor={{ fill: "var(--orange-soft)" }}
                content={({ active, payload }) =>
                  active && payload?.[0] ? (
                    <div className="tip">
                      {dataBR(String(payload[0].payload.dia))} · <b>{String(payload[0].value)} parados</b>
                    </div>
                  ) : null
                }
              />
              <Bar dataKey="parados" fill="var(--orange)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="empty">Este gráfico começa a ser desenhado a partir do primeiro dia de registro automático.</p>
      )}
    </article>
  );

  // ---------- conteúdo de cada página ----------

  const conteudo: Record<Pagina, React.ReactNode> = {
    visao: (
      <>
        <section className="summary">
          <article className="hero">
            <span className="hero-label">Disponibilidade</span>
            <span className="hero-num">{pct(m.disponibilidade)}</span>
            <div className="hero-bar">
              <div style={{ width: `${(m.disponibilidade ?? 0) * 100}%` }} />
              <i style={{ left: `${META_DISPONIBILIDADE * 100}%` }} title="Meta" />
            </div>
            <span className="hero-foot">
              Meta {pct(META_DISPONIBILIDADE, 0)} · {naMeta ? "dentro da meta" : "abaixo da meta"}
            </span>
            {(tend.disp1 !== null || tend.disp7 !== null) && (
              <span className="hero-trend">
                {tend.disp1 !== null && <Seta v={tend.disp1} pp texto="vs ontem" claro />}
                {tend.disp7 !== null && <Seta v={tend.disp7} pp texto="em 7 dias" claro />}
              </span>
            )}
          </article>
          <Numero rotulo="Rodando" valor={m.disponiveis} detalhe={`de ${ativos} veículos ativos`} />
          <Numero rotulo="Parados" valor={parados} detalhe={m.semRetorno ? `${m.semRetorno} sem retorno` : "em manutenção"} tom="laranja" onClick={() => ir("parados")}
            tendencia={tend.par1 !== null ? <Seta v={tend.par1} inverter texto="vs ontem" /> : undefined} />
          <Numero rotulo="Previsão vencida" valor={vencidos.length} detalhe="passaram da data de saída" tom={vencidos.length ? "vermelho" : undefined} onClick={() => ir("vencidos")} />
          <Numero
            rotulo="Custo de oportunidade"
            valor={brl(m.custoOportunidadeDia)}
            sufixo="/dia"
            detalhe={m.custoOportunidadeAcum ? `${brl(m.custoOportunidadeAcum)} acumulado` : "locação dos veículos parados"}
            tom={m.custoOportunidadeDia ? "laranja" : undefined}
          />
        </section>

        <p className="headline">
          Hoje, <b>{m.disponiveis}</b> de {ativos} veículos estão rodando.{" "}
          {parados > 0 ? (
            <>
              <b>{parados}</b> {parados === 1 ? "está parado" : "estão parados"}
              {m.custoOportunidadeDia > 0 && <>, custando <b>{brl(m.custoOportunidadeDia)} por dia</b> de locação</>}
              {m.porSistema[0] && <>; o principal motivo é <b>{m.porSistema[0].nome.toLowerCase()}</b></>}
              {vencidos.length > 0 && <>, e <b className="red">{vencidos.length}</b> {vencidos.length === 1 ? "está" : "estão"} com a previsão de saída vencida</>}.
            </>
          ) : (
            "Nenhum veículo parado."
          )}
        </p>

        <div className="charts">
          <article className="panel">
            <div className="panel-head">
              <h3>Precisam de atenção</h3>
              <button className="link" onClick={() => ir("parados")}>Ver relatório</button>
            </div>
            {m.parados.length === 0 ? (
              <p className="empty">Nenhum veículo parado.</p>
            ) : (
              <ul className="attention">
                {m.parados.slice(0, 5).map((v) => (
                  <li key={v.placa} onClick={() => setSelecionado(v.placa)}>
                    <span className="plate">{v.placa}</span>
                    <span className="a-info">
                      <b>{v.item ? capitalizar(v.item) : v.grupo}</b>
                      <small>{v.grupo} · {v.cliente}{v.statusProcesso && ` · ${capitalizar(v.statusProcesso)}`}</small>
                    </span>
                    <span className={`a-days ${v.atrasado ? "red" : v.diasParado !== null && v.diasParado >= 5 ? "orange" : ""}`}>
                      {v.diasParado ?? "—"}<small>dias</small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </article>
          <div className="col">
            {graficoContrato}
            <article className="panel">
              <div className="panel-head">
                <h3>Principais motivos</h3>
                <button className="link" onClick={() => ir("paradas")}>Ver análise</button>
              </div>
              {m.porSistema.length ? (
                <Barras
                  itens={m.porSistema.slice(0, 3).map((s) => ({ nome: capitalizar(s.nome), valor: s.qtd, texto: String(s.qtd), sub: s.qtd === 1 ? "veículo" : "veículos" }))}
                  max={m.porSistema[0].qtd}
                />
              ) : (
                <p className="empty">Sem paradas com defeito informado.</p>
              )}
            </article>
          </div>
        </div>
      </>
    ),
    parados: <section className="block">{tabelaParados(m.parados, "Nenhum veículo parado neste filtro.")}</section>,
    vencidos: <section className="block">{tabelaParados(vencidos, "Nenhuma previsão vencida.")}</section>,
    frota: (
      <section className="block">
        <div className="scroll">
          <table className="report stack">
            <thead>
              <tr>
                <th>Placa</th>
                <th>Veículo</th>
                <th>Modelo</th>
                <th className="num">Locação/mês</th>
                <th>Contrato</th>
                <th>Proprietário</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((v) => (
                <tr key={v.placa} onClick={() => setSelecionado(v.placa)}>
                  <td data-l="Placa"><span className="plate">{v.placa}</span></td>
                  <td data-l="Veículo">{v.grupo}</td>
                  <td data-l="Modelo">{v.modelo}</td>
                  <td data-l="Valor" className="num">{v.valorMensal ? brl(v.valorMensal) : "—"}</td>
                  <td data-l="Contrato">{v.cliente}</td>
                  <td data-l="Proprietário">{capitalizar(v.proprietario.replace(/ LTDA$/, ""))}</td>
                  <td data-l="Status"><StatusTag s={v.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    ),
    disponibilidade: <div className="charts">{graficoVelocimetro}{graficoSituacao}{graficoContrato}{graficoTipo}</div>,
    paradas: <div className="charts">{graficoCustoContrato}{graficoMotivosPizza}{graficoEtapas}{graficoQuemPaga}{graficoFornecedor}</div>,
    evolucao: <div className="charts">{graficoEvolucao}{graficoParadosDia}</div>,
  };

  const contagem: Partial<Record<Pagina, { n: number; alerta?: boolean }>> = {
    parados: { n: m.parados.length },
    vencidos: { n: vencidos.length, alerta: true },
    frota: { n: filtrados.length },
  };

  return (
    <div className={`shell ${menuAberto ? "menu-open" : ""}`}>
      {/* ================= MENU LATERAL ================= */}
      <aside className="side" aria-label="Menu">
        <div className="side-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/ultra-logo-branco.png" alt="Grupo Ultra Engenharia" />
          <p className="side-sub"><i />Gestão de frota</p>
        </div>

        <nav className="side-nav">
          <p className="side-label">Painel</p>
          <MenuItem icone="home" rotulo="Visão geral" ativo={pagina === "visao"} onClick={() => ir("visao")} />

          <p className="side-label">Frotas</p>
          {["TODOS", ...clientes].map((c) => (
            <button
              key={c}
              className={`side-item frota ${cliente === c ? "on" : ""}`}
              onClick={() => { setCliente(c); setMenuAberto(false); }}
              aria-current={cliente === c ? "true" : undefined}
            >
              <Icone nome={c === "TODOS" ? "grid" : "truck"} />
              <span>{rotuloFrota(c)}</span>
              <em>{tamanhoFrota[c] ?? 0}</em>
            </button>
          ))}

          <p className="side-label">Camadas</p>
          {(["Relatório", "Gráficos"] as const).map((g) => (
            <div key={g} className="side-group">
              <button
                className={`side-item ${info.grupo === g ? "in-group" : ""}`}
                onClick={() => setAbertos((a) => ({ ...a, [g]: !a[g] }))}
                aria-expanded={abertos[g]}
              >
                <Icone nome={g === "Relatório" ? "table" : "chart"} />
                <span>{g}</span>
                <Icone nome="chevron" className={`chev ${abertos[g] ? "open" : ""}`} />
              </button>
              {abertos[g] && (
                <div className="side-sub-list">
                  {(Object.keys(PAGINAS) as Pagina[])
                    .filter((p) => PAGINAS[p].grupo === g)
                    .map((p) => (
                      <button key={p} className={`side-subitem ${pagina === p ? "on" : ""}`} onClick={() => ir(p)}>
                        <span>{PAGINAS[p].titulo}</span>
                        {contagem[p] && (
                          <em className={contagem[p]!.alerta && contagem[p]!.n > 0 ? "alert" : ""}>{contagem[p]!.n}</em>
                        )}
                      </button>
                    ))}
                </div>
              )}
            </div>
          ))}

          <p className="side-label">Preferências</p>
          <MenuItem
            icone={tema === "dark" ? "sun" : "moon"}
            rotulo={tema === "dark" ? "Modo claro" : "Modo escuro"}
            onClick={() => temaStore.set(tema === "dark" ? "light" : "dark")}
          />
          {!planilhaSemStatus && (
            <MenuItem icone="flask" rotulo={demo ? "Ver dados reais" : "Ver simulação"} onClick={() => setDemo((d) => !d)} />
          )}
          {usuario?.papel === "admin" && !usuario.local && (
            <a className="side-item" href="/usuarios">
              <Icone nome="users" />
              <span>Usuários e acessos</span>
            </a>
          )}
        </nav>

        <div className="side-foot">
          {usuario && !usuario.local ? (
            <div className="side-user">
              <span className="avatar">{usuario.nome.charAt(0).toUpperCase()}</span>
              <span className="who">
                <b>{usuario.nome}</b>
                <small>{{ admin: "Administrador", editor: "Editor", leitor: "Leitor" }[usuario.papel]}</small>
              </span>
              <form action={sair}>
                <button className="logout">Sair</button>
              </form>
            </div>
          ) : (
            <b>Grupo Ultra Engenharia</b>
          )}
          <span>{estatico ? `Prévia de ${horaLeitura}` : `Planilha lida às ${horaLeitura}`}</span>
        </div>
      </aside>
      <div className="scrim" onClick={() => setMenuAberto(false)} aria-hidden />

      {/* ================= ÁREA PRINCIPAL ================= */}
      <div className="main">
        <header className="topbar">
          <button className="hamb" onClick={() => setMenuAberto(true)} aria-label="Abrir menu">
            <Icone nome="menu" />
          </button>
          <nav className="crumbs" aria-label="Você está em">
            <span>{nomeFrota}</span>
            {info.grupo && (<><Icone nome="chevron" /><span>{info.grupo}</span></>)}
            <Icone nome="chevron" />
            <b>{info.titulo}</b>
          </nav>
          <label className="field search">
            <Icone nome="search" />
            <input placeholder="Buscar placa" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </label>
          <span className={`status-live ${erro ? "bad" : estatico ? "still" : ""}`}>
            <i />
            {erro ? "Falha na leitura" : estatico ? "Prévia" : "Ao vivo"}
          </span>
        </header>

        <main className="wrap">
          <section className="intro">
            <div>
              <p className="date">{dataExtenso.charAt(0).toUpperCase() + dataExtenso.slice(1)}</p>
              <h1>{pagina === "visao" ? nomeFrota : info.titulo}</h1>
              {pagina !== "visao" && <p className="frota-chip">{nomeFrota}</p>}
            </div>
            <div className="filters">
              <div className="seg" role="group" aria-label="Contrato">
                {["TODOS", ...clientes].map((c) => (
                  <button key={c} className={cliente === c ? "on" : ""} onClick={() => setCliente(c)}>
                    {c === "TODOS" ? "Completa" : c}
                  </button>
                ))}
              </div>
              <select className="field" value={grupo} onChange={(e) => setGrupo(e.target.value)} aria-label="Tipo de veículo">
                <option value="TODOS">Todos os tipos</option>
                {grupos.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </div>
          </section>

          {erro && <div className="note bad">{erro}</div>}
          {(demo || planilhaSemStatus) && (
            <div className="note">
              <label className="switch" aria-label="Ligar ou desligar simulação">
                <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
                <span />
              </label>
              <p>
                <b>Simulação {demo ? "ligada" : "desligada"}.</b> Placas, modelos e contratos são os reais da planilha.
                {demo ? " Status, defeitos, custos e prazos são fictícios, só para demonstração." : " A aba CONTROLE DIÁRIO ainda não existe na planilha."}
              </p>
            </div>
          )}

          {conteudo[pagina]}

          <footer className="foot">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/ultra-icone.png" alt="" width={20} height={20} />
            <span>Dados da planilha de frota (cadastro + CONTROLE DIÁRIO){estatico ? " · prévia sem atualização automática" : " · se renova sozinho a cada 2 min"}</span>
          </footer>
        </main>
      </div>

      {veiculoAberto && (
        <Ficha
          v={veiculoAberto}
          hoje={hoje}
          onClose={() => setSelecionado(null)}
          podeEditar={podeEditar}
          bloqueio={demo ? "Desligue a simulação para editar os dados reais." : estatico ? "A edição não funciona na prévia." : null}
          gabarito={gabarito}
          onSalvo={() => router.refresh()}
        />
      )}
    </div>
  );
}

// ---------- componentes ----------

function MenuItem({ icone, rotulo, ativo, onClick }: { icone: IconeNome; rotulo: string; ativo?: boolean; onClick: () => void }) {
  return (
    <button className={`side-item ${ativo ? "on" : ""}`} onClick={onClick} aria-current={ativo ? "page" : undefined}>
      <Icone nome={icone} />
      <span>{rotulo}</span>
    </button>
  );
}

function Numero({ rotulo, valor, sufixo, detalhe, tom, onClick, tendencia }: {
  rotulo: string; valor: number | string; sufixo?: string; detalhe: string; tom?: "laranja" | "vermelho"; onClick?: () => void; tendencia?: React.ReactNode;
}) {
  const Tag = onClick ? "button" : "article";
  return (
    <Tag className={`stat ${tom ?? ""} ${onClick ? "clickable" : ""}`} onClick={onClick}>
      <span className="stat-label">{rotulo}</span>
      <span className="stat-num">
        {valor}
        {sufixo && <small>{sufixo}</small>}
      </span>
      <span className="stat-sub">{detalhe}</span>
      {tendencia}
    </Tag>
  );
}

/** Seta de tendência: ▲ subiu, ▼ caiu. Verde quando melhora, vermelho quando piora. */
function Seta({ v, pp, inverter, texto, claro }: { v: number; pp?: boolean; inverter?: boolean; texto: string; claro?: boolean }) {
  const parado = Math.abs(v) < (pp ? 0.0005 : 0.5);
  const melhorou = inverter ? v < 0 : v > 0;
  const tom = parado ? "igual" : melhorou ? "bom" : "ruim";
  const valor = pp ? `${Math.abs(v * 100).toFixed(1).replace(".", ",")} p.p.` : String(Math.abs(Math.round(v)));
  return (
    <span className={`seta ${tom} ${claro ? "claro" : ""}`}>
      <b>{parado ? "=" : v > 0 ? "▲" : "▼"}</b> {parado ? "estável" : valor} <small>{texto}</small>
    </span>
  );
}

/** Velocímetro (meia-lua) de 50% a 100%: vermelho abaixo de 80%, laranja até a meta, cheio acima dela. */
function Velocimetro({ valor, meta }: { valor: number | null; meta: number }) {
  const MIN = 0.5;
  const escala = (x: number) => Math.min(1, Math.max(0, (x - MIN) / (1 - MIN)));
  const ang = (x: number) => Math.PI * (1 - escala(x));
  const ponto = (x: number, r: number) => [100 + r * Math.cos(ang(x)), 100 - r * Math.sin(ang(x))];
  const arco = (a: number, b: number, r: number) => {
    const [x1, y1] = ponto(a, r);
    const [x2, y2] = ponto(b, r);
    return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
  };
  const v = valor ?? MIN;
  const [nx, ny] = ponto(v, 58);
  const [mx1, my1] = ponto(meta, 68);
  const [mx2, my2] = ponto(meta, 92);
  return (
    <div className="gauge">
      <svg viewBox="0 0 200 108" role="img" aria-label={`Disponibilidade ${pct(valor)}`}>
        <path d={arco(MIN, 0.8, 80)} stroke="#e3262b" strokeWidth="16" fill="none" />
        <path d={arco(0.8, meta, 80)} stroke="var(--orange)" strokeWidth="16" fill="none" />
        <path d={arco(meta, 1, 80)} stroke="var(--text)" strokeWidth="16" fill="none" opacity="0.9" />
        <line x1={mx1} y1={my1} x2={mx2} y2={my2} stroke="var(--bg)" strokeWidth="3" />
        <line x1="100" y1="100" x2={nx} y2={ny} stroke="var(--text)" strokeWidth="4" strokeLinecap="round" />
        <circle cx="100" cy="100" r="7" fill="var(--orange)" />
      </svg>
      <div className="gauge-scale"><span>50%</span><span>meta {pct(meta, 0)}</span><span>100%</span></div>
      <div className="gauge-num">
        <b>{pct(valor)}</b>
        <small>{valor !== null && valor >= meta ? "dentro da meta" : "abaixo da meta"}</small>
      </div>
    </div>
  );
}

/** Gráfico de pizza (rosca) com legenda e percentuais. */
function Rosca({ itens, centro, centroSub, moeda }: {
  itens: { nome: string; valor: number; cor: string }[]; centro: string; centroSub: string; moeda?: boolean;
}) {
  const total = itens.reduce((s, i) => s + i.valor, 0) || 1;
  return (
    <div className="donut">
      <div className="donut-fig">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={itens} dataKey="valor" nameKey="nome" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none" isAnimationActive={false}>
              {itens.map((i) => <Cell key={i.nome} fill={i.cor} />)}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <div className="tip">
                    {String(payload[0].name)} · <b>{moeda ? brl(Number(payload[0].value)) : String(payload[0].value)}</b>
                  </div>
                ) : null
              }
            />
          </PieChart>
        </ResponsiveContainer>
        <div className={`donut-center ${moeda ? "moeda" : ""}`}>
          <b>{centro}</b>
          <small>{centroSub}</small>
        </div>
      </div>
      <ul className="donut-legend">
        {itens.map((i) => (
          <li key={i.nome}>
            <i style={{ background: i.cor }} />
            <span>{i.nome}</span>
            <b>{moeda ? brl(i.valor) : i.valor}</b>
            <em>{pct(i.valor / total, 0)}</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Barras({ itens, max, meta, larga }: { itens: { nome: string; valor: number; texto: string; sub: string }[]; max: number; meta?: number; larga?: boolean }) {
  return (
    <ul className={`hbars ${larga ? "wide-val" : ""}`}>
      {itens.map((it) => (
        <li key={it.nome}>
          <span className="hb-name">{it.nome}</span>
          <div className="hb-track">
            <div className={`hb-fill ${meta !== undefined && it.valor < meta ? "below" : ""}`} style={{ width: `${max ? (it.valor / max) * 100 : 0}%` }} />
            {meta !== undefined && <i className="hb-goal" style={{ left: `${meta * 100}%` }} />}
          </div>
          <span className="hb-val">
            <b>{it.texto}</b>
            <small>{it.sub}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}

function StatusTag({ s }: { s: Status }) {
  return <span className={`st st-${s.replace(" ", "-").toLowerCase()}`}>{ROTULO[s]}</span>;
}

function Ficha({ v, hoje, onClose, podeEditar, bloqueio, gabarito, onSalvo }: {
  v: Veiculo; hoje: string; onClose: () => void; podeEditar: boolean; bloqueio: string | null; gabarito: Gabarito | null; onSalvo: () => void;
}) {
  const [editando, setEditando] = useState(false);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const grupos: [string, [string, string][]][] = [
    ["Veículo", [
      ["Tipo", v.grupo],
      ["Modelo", v.modelo],
      ["Locação mensal", v.valorMensal ? brl(v.valorMensal) : "—"],
      ["Custo por dia parado", v.valorMensal ? brl(v.valorMensal / diasTotaisMes(hoje)) : "—"],
      ["Proprietário", capitalizar(v.proprietario)],
      ["Contrato", v.cliente],
      ["Cliente", v.subcliente ? capitalizar(v.subcliente) : "—"],
      ["KM atual", v.km ? v.km.toLocaleString("pt-BR") : "—"],
    ]],
    ["Manutenção", [
      ["Tipo", v.tipoManutencao ? capitalizar(v.tipoManutencao) : "—"],
      ["Origem", v.origem ? capitalizar(v.origem) : "—"],
      ["Defeito", v.item ? capitalizar(v.item) : "—"],
      ["Etapa", v.statusProcesso ? capitalizar(v.statusProcesso) : "—"],
      ["Desde", dataBR(v.dataProcesso)],
      ["Previsão de saída", dataBR(v.previsaoSaida)],
      ["Valor do reparo", v.valor ? brl(v.valor) : "—"],
      ["Custo de oportunidade acumulado", v.status === "INDISPONIVEL" || v.status === "SEM RETORNO" ? brl(custoAcumulado(v.valorMensal, v.dataProcesso, hoje)) : "—"],
      ["Quem paga", v.responsabilidadeCusto ? capitalizar(v.responsabilidadeCusto) : "—"],
      ["Fornecedor", v.fornecedor ? capitalizar(v.fornecedor) : "—"],
    ]],
  ];
  const atrasado = v.previsaoSaida && v.previsaoSaida < hoje && v.status !== "DISPONIVEL";
  return (
    <div className="overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Veículo ${v.placa}`}>
        <button className="close" onClick={onClose} aria-label="Fechar">✕</button>
        <span className="plate big">{v.placa}</span>
        <div className="drawer-status">
          <StatusTag s={v.status} />
          {atrasado && <span className="st st-late">Previsão vencida</span>}
        </div>
        {podeEditar && !editando && (
          bloqueio ? <p className="muted small">{bloqueio}</p> : (
            <button className="btn edit-btn" onClick={() => setEditando(true)}>Atualizar este veículo</button>
          )
        )}
        {editando && <FormEdicao v={v} gabarito={gabarito} onCancel={() => setEditando(false)} onSalvo={() => { setEditando(false); onSalvo(); }} />}
        {!editando && grupos.map(([titulo, linhas]) => (
          <section key={titulo}>
            <h4>{titulo}</h4>
            <dl>
              {linhas.map(([k, val]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{val}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {!editando && v.observacao && (
          <section>
            <h4>Observação</h4>
            <p>{v.observacao}</p>
          </section>
        )}
      </aside>
    </div>
  );
}

/** Formulário de atualização: grava direto na linha da placa na planilha. */
function FormEdicao({ v, gabarito, onCancel, onSalvo }: { v: Veiculo; gabarito: Gabarito | null; onCancel: () => void; onSalvo: () => void }) {
  const [salvando, iniciar] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const statusAtual = { DISPONIVEL: "DISPONIVEL", INDISPONIVEL: "INDISPONIVEL", "SEM RETORNO": "SEM RETORNO", INATIVO: "INATIVO", "SEM INFO": "" }[v.status];
  const tipoAtual = gabarito?.tiposManutencao.find((t) => t.toUpperCase().endsWith(v.tipoManutencao)) ?? v.tipoManutencao;
  const opcoes = (lista: string[] | undefined, atual: string) => {
    const l = [...(lista ?? [])];
    if (atual && !l.includes(atual)) l.unshift(atual);
    return l;
  };
  const enviar = (form: FormData) => {
    const campos: Record<string, string> = {};
    form.forEach((valor, nome) => (campos[nome] = String(valor)));
    iniciar(async () => {
      const r = await salvarVeiculo(v.placa, campos);
      if (r.ok) {
        setMsg({ ok: true, texto: r.mensagem ?? "Salvo." });
        onSalvo();
      } else setMsg({ ok: false, texto: r.erro });
    });
  };
  const sel = (nome: string, rotulo: string, lista: string[], atual: string) => (
    <label>
      {rotulo}
      <select name={nome} defaultValue={atual} className="field">
        <option value="">—</option>
        {opcoes(lista, atual).map((o) => <option key={o} value={o}>{capitalizar(o)}</option>)}
      </select>
    </label>
  );
  const txt = (nome: string, rotulo: string, atual: string, tipo = "text") => (
    <label>
      {rotulo}
      <input name={nome} type={tipo} defaultValue={atual} className="field" inputMode={tipo === "number" ? "decimal" : undefined} />
    </label>
  );
  return (
    <form className="edit" action={enviar}>
      <p className="muted small">As alterações vão direto para a planilha, na linha desta placa.</p>
      {sel("STATUS", "Status", gabarito?.status ?? ["DISPONIVEL", "INDISPONIVEL", "SEM RETORNO", "INATIVO"], statusAtual)}
      {sel("TIPO DE MANUTENÇÃO", "Tipo de manutenção", gabarito?.tiposManutencao ?? [], tipoAtual)}
      {sel("ITEM DA MANUTENÇÃO", "Defeito (sistema - item)", gabarito?.itens ?? [], v.item)}
      {txt("SUB ITEM DA MANUTENÇÃO", "Sub item", v.subItem)}
      {sel("ORIGEM", "Origem", gabarito?.origens ?? [], v.origem)}
      {sel("STATUS PROCESSO", "Etapa do reparo", gabarito?.etapas ?? [], v.statusProcesso)}
      <div className="two">
        {txt("DATA PROCESSO", "Parado desde", v.dataProcesso ?? "", "date")}
        {txt("PREVISÃO DE SAÍDA", "Previsão de saída", v.previsaoSaida ?? "", "date")}
      </div>
      <div className="two">
        {txt("VALOR GASTO", "Valor (R$)", v.valor ? String(v.valor) : "", "number")}
        {txt("KM ATUAL", "KM atual", v.km ? String(v.km) : "", "number")}
      </div>
      {txt("FORNECEDOR", "Fornecedor", v.fornecedor)}
      {txt("RESPONSABILIDADE DO CUSTO", "Quem paga", v.responsabilidadeCusto)}
      {txt("RESPONSÁVEL EVO", "Responsável", v.responsavel)}
      {txt("MAPA DA COTAÇÃO", "Mapa da cotação", v.mapaCotacao)}
      <label>
        Observação
        <textarea name="OBSERVAÇÃO" defaultValue={v.observacao} className="field" rows={3} />
      </label>
      {msg && <p className={msg.ok ? "ok-msg" : "auth-erro"}>{msg.texto}</p>}
      <div className="edit-actions">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={salvando}>Cancelar</button>
        <button className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar na planilha"}</button>
      </div>
    </form>
  );
}

type IconeNome = "sun" | "moon" | "search" | "home" | "table" | "chart" | "chevron" | "menu" | "flask" | "users" | "grid" | "truck";
function Icone({ nome, className }: { nome: IconeNome; className?: string }) {
  const p = {
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
    moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />,
    search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></>,
    home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-6h4v6" /></>,
    table: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M3 14.5h18M9 9v11" /></>,
    chart: <><path d="M4 20V4M4 20h16" /><path d="m7 15 4-4 3 3 5-6" /></>,
    chevron: <path d="m9 6 6 6-6 6" />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    flask: <><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" /></>,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    truck: <><path d="M3 7h11v9H3z" /><path d="M14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
    users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.6 2.6 3 5.2" /></>,
  }[nome];
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {p}
    </svg>
  );
}
