// Tipos, limpeza dos dados da planilha e cálculos do painel.
// Tudo aqui roda tanto no servidor quanto no navegador (sem dependências).

export type Status = "DISPONIVEL" | "INDISPONIVEL" | "SEM RETORNO" | "INATIVO" | "SEM INFO";

export type Veiculo = {
  placa: string;
  tipoFrota: string; // ex: "04 - PESADO - CAMINHÃO COM GUINDAUTO"
  grupo: string; // ex: "Caminhão c/ Guindauto"
  modelo: string;
  ano: string;
  categoria: string;
  proprietario: string;
  cliente: string; // "MA" | "AP" | ...
  status: Status;
  tipoManutencao: string;
  km: number | null;
  origem: string;
  item: string; // "HIDRAULICO - MANGUEIRAS"
  sistema: string; // "HIDRAULICO"
  subItem: string;
  responsavel: string;
  statusProcesso: string;
  dataProcesso: string | null; // ISO yyyy-mm-dd
  mapaCotacao: string;
  valor: number | null;
  responsabilidadeCusto: string;
  fornecedor: string;
  previsaoSaida: string | null; // ISO
  observacao: string;
};

export const ETAPAS_PROCESSO = [
  "EM COTAÇÃO",
  "EM APROVAÇÃO",
  "EM EXECUÇÃO",
  "AGUARDANDO PAGAMENTO",
] as const;

/** Meta de disponibilidade usada para colorir o indicador principal. */
export const META_DISPONIBILIDADE = 0.9;

// ---------- limpeza ----------

const txt = (v: unknown) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

function normStatus(v: string): Status {
  const s = semAcento(txt(v));
  if (!s) return "SEM INFO";
  if (s.startsWith("DISP")) return "DISPONIVEL";
  if (s.startsWith("INDISP")) return "INDISPONIVEL";
  if (s.startsWith("SEM RET")) return "SEM RETORNO";
  if (s.startsWith("INAT")) return "INATIVO";
  return "SEM INFO";
}

function normTipoFrota(v: string): string {
  let s = txt(v);
  // Na planilha alguns MIDSKY vieram numerados errado ("2 - PESADO - MIDSKY", "8 - ...").
  if (/PESADO - MIDSKY/.test(s)) s = "01 - PESADO - MIDSKY";
  // "2 - X" -> "02 - X"
  s = s.replace(/^(\d)\s-/, "0$1 -");
  return s;
}

const GRUPOS: Record<string, string> = {
  "01": "Midsky",
  "02": "Sky",
  "04": "Caminhão c/ Guindauto",
  "05": "Pickup leve",
  "06": "Pickup média",
  "07": "Veículo leve",
  "08": "Carreta",
  "09": "Pickup média CD",
  "10": "Semirreboque",
  "11": "Máquinas",
};

function grupoDe(tipo: string): string {
  const cod = tipo.slice(0, 2);
  return GRUPOS[cod] ?? (tipo || "Não informado");
}

function normModelo(v: string) {
  return txt(v).replace(/^VOLKSWAGER\//, "VW/").replace(/^VOLKSWAGEN\//, "VW/").replace(/MERCEDES-BENS/, "MERCEDES-BENZ");
}

function normCliente(v: string) {
  const s = txt(v);
  const m = s.match(/-(\w{2})$/);
  return m ? m[1] : s || "—";
}

/** Converte "R$ 1.234,56", "1234.56" ou "1.234" em número. */
export function parseValor(v: string): number | null {
  let s = String(v ?? "").replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * Datas vêm como texto. A planilha está em formato americano (m/d/aaaa),
 * mas se alguém mudar o idioma para Brasil vira d/m/aaaa — tentamos detectar.
 */
export function parseData(v: string, ordem: "mdy" | "dmy" = "mdy"): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  let y = Number(m[3]);
  if (y < 100) y += 2000;
  let mes: number, dia: number;
  if (a > 12) [dia, mes] = [a, b];
  else if (b > 12) [mes, dia] = [a, b];
  else if (ordem === "dmy") [dia, mes] = [a, b];
  else [mes, dia] = [a, b];
  const iso = `${y}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/** Recebe as linhas da aba BASE OP (já com cabeçalho) e devolve veículos limpos. */
export function normalizar(rows: Record<string, string>[], ordemData: "mdy" | "dmy" = "mdy"): Veiculo[] {
  const get = (r: Record<string, string>, nome: string) => {
    const alvo = semAcento(nome);
    const chave = Object.keys(r).find((k) => semAcento(txt(k)) === alvo);
    return chave ? r[chave] ?? "" : "";
  };

  return rows
    .map((r) => {
      const placa = txt(get(r, "PLACA"));
      const tipoFrota = normTipoFrota(get(r, "TIPO FROTA"));
      const item = txt(get(r, "ITEM DA MANUTENCAO"));
      return {
        placa,
        tipoFrota,
        grupo: grupoDe(tipoFrota),
        modelo: normModelo(get(r, "MARCA/MODELO")),
        ano: txt(get(r, "ANO FABRICACAO")),
        categoria: txt(get(r, "CATEGORIA")),
        proprietario: txt(get(r, "PROPRIETARIO")),
        cliente: normCliente(get(r, "CLIENTE")),
        status: normStatus(get(r, "STATUS")),
        tipoManutencao: txt(get(r, "TIPO DE MANUTENCAO")).replace(/^MANUTENCAO |^MANUTENÇÃO /, ""),
        km: parseValor(get(r, "KM ATUAL")),
        origem: txt(get(r, "ORIGEM")),
        item,
        sistema: item ? item.split(" - ")[0].trim() : "",
        subItem: txt(get(r, "SUB ITEM DA MANUTENCAO")),
        responsavel: txt(get(r, "RESPONSAVEL EVO")),
        statusProcesso: txt(get(r, "STATUS PROCESSO")),
        dataProcesso: parseData(get(r, "DATA PROCESSO"), ordemData),
        mapaCotacao: txt(get(r, "MAPA DA COTACAO")),
        valor: parseValor(get(r, "VALOR GASTO")),
        responsabilidadeCusto: txt(get(r, "RESPONSABILIDADE DO CUSTO")),
        fornecedor: txt(get(r, "FORNECEDOR")),
        previsaoSaida: parseData(get(r, "PREVISAO DE SAIDA"), ordemData),
        observacao: String(get(r, "OBSERVACAO") ?? "").trim(),
      } satisfies Veiculo;
    })
    .filter((v) => /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(v.placa));
}

// ---------- simulação (para demonstração enquanto a planilha não tem status) ----------

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967295;
}

const ITENS_DEMO = [
  "HIDRAULICO - MANGUEIRAS",
  "HIDRAULICO - VAZAMENTOS",
  "HIDRAULICO - COMANDO HIDRAULICO",
  "MECÂNICO - FREIO",
  "MECÂNICO - PNEU",
  "MECÂNICO - EMBREAGEM",
  "ELÉTRICO - BATERIA",
  "ELÉTRICO - PANE ELÉTRICA",
  "FUNILARIO - CARROCERIA",
  "MOTOR - OLEO E FILTROS",
  "DOCUMENTAL - CRLV 2025 VENCIDO",
];

/** Gera status fictícios estáveis (mesma placa = mesmo resultado) só para visualizar o painel. */
export function simular(veiculos: Veiculo[], hojeISO: string): Veiculo[] {
  const hoje = new Date(hojeISO + "T12:00:00");
  const addDias = (n: number) => {
    const d = new Date(hoje);
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  return veiculos.map((v) => {
    const r = hash(v.placa);
    const r2 = hash(v.placa + "x");
    const r3 = hash(v.placa + "y");
    let status: Status = "DISPONIVEL";
    if (r < 0.02) status = "INATIVO";
    else if (r < 0.04) status = "SEM RETORNO";
    else if (r < 0.115) status = "INDISPONIVEL";
    if (status !== "INDISPONIVEL" && status !== "SEM RETORNO") {
      return { ...v, status, km: Math.round(20000 + r2 * 140000) };
    }
    const item = ITENS_DEMO[Math.floor(r2 * ITENS_DEMO.length)];
    return {
      ...v,
      status,
      km: Math.round(20000 + r2 * 140000),
      tipoManutencao: r3 < 0.7 ? "CORRETIVA" : r3 < 0.9 ? "PREVENTIVA" : "SINISTRO",
      origem: ["PANE", "INSPEÇÃO EQTL", "INSPEÇÃO ULTRA", "PLANO DE MANUTENÇÃO"][Math.floor(r3 * 4)],
      item,
      sistema: item.split(" - ")[0],
      statusProcesso: ETAPAS_PROCESSO[Math.floor(r3 * ETAPAS_PROCESSO.length)],
      dataProcesso: addDias(-Math.round(1 + r2 * 14)),
      valor: Math.round(300 + r3 * 9000),
      fornecedor: ["OFICINA A", "OFICINA B", "HIDRÁULICA C", "AUTO ELÉTRICA D"][Math.floor(r2 * 4)],
      responsabilidadeCusto: r2 < 0.5 ? "ULTRA" : "LOCADORA",
      previsaoSaida: addDias(Math.round(-3 + r3 * 8)),
    };
  });
}

// ---------- cálculos ----------

export function diasEntre(deISO: string, ateISO: string) {
  return Math.round((Date.parse(ateISO) - Date.parse(deISO)) / 86400000);
}

export function calcular(veiculos: Veiculo[], hojeISO: string) {
  const conta = (s: Status) => veiculos.filter((v) => v.status === s).length;
  const disponiveis = conta("DISPONIVEL");
  const indisponiveis = conta("INDISPONIVEL");
  const semRetorno = conta("SEM RETORNO");
  const inativos = conta("INATIVO");
  const semInfo = conta("SEM INFO");
  const ativos = veiculos.length - inativos - semInfo; // base do cálculo
  const disponibilidade = ativos > 0 ? disponiveis / ativos : null;

  const parados = veiculos
    .filter((v) => v.status === "INDISPONIVEL" || v.status === "SEM RETORNO")
    .map((v) => ({
      ...v,
      diasParado: v.dataProcesso ? Math.max(0, diasEntre(v.dataProcesso, hojeISO)) : null,
      atrasado: v.previsaoSaida ? v.previsaoSaida < hojeISO : false,
    }))
    .sort((a, b) => (b.diasParado ?? -1) - (a.diasParado ?? -1));

  const agrupar = (lista: Veiculo[], chave: (v: Veiculo) => string) => {
    const m = new Map<string, Veiculo[]>();
    for (const v of lista) {
      const k = chave(v) || "Não informado";
      m.set(k, [...(m.get(k) ?? []), v]);
    }
    return m;
  };

  const porGrupo = [...agrupar(veiculos, (v) => v.grupo)].map(([nome, vs]) => {
    const atv = vs.filter((v) => v.status !== "INATIVO" && v.status !== "SEM INFO").length;
    const disp = vs.filter((v) => v.status === "DISPONIVEL").length;
    return {
      nome,
      total: vs.length,
      disponivel: disp,
      parado: vs.filter((v) => v.status === "INDISPONIVEL" || v.status === "SEM RETORNO").length,
      pct: atv ? disp / atv : null,
    };
  }).sort((a, b) => b.total - a.total);

  const porCliente = [...agrupar(veiculos, (v) => v.cliente)].map(([nome, vs]) => {
    const atv = vs.filter((v) => v.status !== "INATIVO" && v.status !== "SEM INFO").length;
    const disp = vs.filter((v) => v.status === "DISPONIVEL").length;
    return { nome, total: vs.length, disponivel: disp, pct: atv ? disp / atv : null };
  });

  const porSistema = [...agrupar(parados, (v) => v.sistema)]
    .map(([nome, vs]) => ({ nome, qtd: vs.length }))
    .sort((a, b) => b.qtd - a.qtd);

  const etapas = ETAPAS_PROCESSO.map((e) => ({
    nome: e,
    qtd: parados.filter((v) => v.statusProcesso === e).length,
    valor: parados.filter((v) => v.statusProcesso === e).reduce((s, v) => s + (v.valor ?? 0), 0),
  }));

  const porFornecedor = [...agrupar(parados.filter((v) => v.valor), (v) => v.fornecedor)]
    .map(([nome, vs]) => ({ nome, valor: vs.reduce((s, v) => s + (v.valor ?? 0), 0), qtd: vs.length }))
    .sort((a, b) => b.valor - a.valor);

  return {
    total: veiculos.length,
    disponiveis,
    indisponiveis,
    semRetorno,
    inativos,
    semInfo,
    disponibilidade,
    parados,
    atrasados: parados.filter((p) => p.atrasado).length,
    custoAberto: parados.reduce((s, v) => s + (v.valor ?? 0), 0),
    porGrupo,
    porCliente,
    porSistema,
    etapas,
    porFornecedor,
  };
}

// ---------- histórico, evolução e tendências ----------

/** Opções da aba GABARITO, usadas no formulário de edição. */
export type Gabarito = {
  status: string[];
  tiposManutencao: string[];
  itens: string[];
  origens: string[];
  etapas: string[];
};

/** Uma linha da foto diária (tabela frota_diaria). */
export type RegistroDia = { dia: string; placa: string; status: Status };

export type PontoSerie = { dia: string; pct: number; parados: number };

/**
 * Curva diária a partir das fotos guardadas, considerando só as placas do filtro atual.
 * O ponto de hoje vem da leitura ao vivo (substitui a foto de hoje, se houver).
 */
export function serieReal(
  registros: RegistroDia[],
  placas: Set<string>,
  hojeISO: string,
  hojePct: number | null,
  hojeParados: number,
): PontoSerie[] {
  const porDia = new Map<string, { disp: number; base: number; parados: number }>();
  for (const r of registros) {
    if (!placas.has(r.placa) || r.dia >= hojeISO) continue;
    const d = porDia.get(r.dia) ?? { disp: 0, base: 0, parados: 0 };
    if (r.status !== "INATIVO" && r.status !== "SEM INFO") d.base++;
    if (r.status === "DISPONIVEL") d.disp++;
    if (r.status === "INDISPONIVEL" || r.status === "SEM RETORNO") d.parados++;
    porDia.set(r.dia, d);
  }
  const pts = [...porDia]
    .filter(([, d]) => d.base > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dia, d]) => ({ dia, pct: d.disp / d.base, parados: d.parados }));
  if (hojePct !== null) pts.push({ dia: hojeISO, pct: hojePct, parados: hojeParados });
  return pts.slice(-60);
}

/** Curva fictícia (modo simulação). */
export function serieSimulada(atual: number | null, ativos: number, hojeISO: string, dias = 30): PontoSerie[] {
  if (atual === null) return [];
  const hoje = new Date(hojeISO + "T12:00:00");
  const pts: PontoSerie[] = [];
  for (let i = dias - 1; i >= 0; i--) {
    const d = new Date(hoje);
    d.setDate(d.getDate() - i);
    const dia = d.toISOString().slice(0, 10);
    const ruido = i === 0 ? 0 : (hash(dia) - 0.5) * 0.035 + Math.sin(i / 4) * 0.015 - i * 0.0006;
    const pct = Math.min(1, Math.max(0, atual + ruido));
    pts.push({ dia, pct, parados: Math.round((1 - pct) * ativos) });
  }
  return pts;
}

/** Variação em relação a N dias atrás (pega o ponto mais próximo que existir). */
export function variacao(serie: PontoSerie[], diasAtras: number, campo: "pct" | "parados") {
  if (serie.length < 2) return null;
  const atual = serie[serie.length - 1];
  const alvo = new Date(Date.parse(atual.dia) - diasAtras * 86400000).toISOString().slice(0, 10);
  const anterior = [...serie].reverse().find((p) => p.dia <= alvo);
  if (!anterior || anterior.dia === atual.dia) return null;
  return atual[campo] - anterior[campo];
}
