// Tipos, limpeza dos dados da planilha e cálculos do painel.
// Tudo aqui roda tanto no servidor quanto no navegador (sem dependências).

export type Status = "DISPONIVEL" | "INDISPONIVEL" | "SEM RETORNO" | "INATIVO" | "SEM INFO";

export type Veiculo = {
  placa: string;
  tipoFrota: string; // texto original do tipo, ex: "04 - PESADO - MUNCK" ou "CAMINHÃO GUINDAUTO"
  grupo: string; // tipo padronizado, ex: "Caminhão c/ Munck"
  modelo: string;
  proprietario: string;
  cliente: string; // contrato: "Amapá", "CEMIG", "Pará", "Maranhão", "Obras menores"
  subcliente: string; // cliente como está na aba FROTA COMPLETA, ex: "CEMIG 59525"
  valorMensal: number | null; // coluna VALORES da aba FROTA COMPLETA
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
  valor: number | null; // valor gasto no reparo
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

/** Abas da planilha. Cada aba de contrato vira um filtro no painel. */
export const ABA_CADASTRO = "FROTA COMPLETA";
export const ABA_CONTROLE = "CONTROLE DIÁRIO";
/** Ordem das frotas no menu (pedida pelo cliente). */
export const ORDEM_FROTAS = ["Amapá", "CEMIG", "Pará", "Maranhão", "Obras menores"];

export const ABAS_CONTRATO = [
  { aba: "FROTA PARÁ", nome: "Pará" },
  { aba: "FROTA MARANHÃO", nome: "Maranhão" },
  { aba: "FROTA AMAPÁ", nome: "Amapá" },
  { aba: "FROTA CEMIG", nome: "CEMIG" },
  { aba: "OBRAS MENORES", nome: "Obras menores" },
] as const;

/** Cabeçalho da aba CONTROLE DIÁRIO (a pessoa lança só os veículos com problema). */
export const COLUNAS_CONTROLE = [
  "PLACA",
  "STATUS",
  "TIPO DE MANUTENÇÃO",
  "KM ATUAL",
  "ORIGEM",
  "ITEM DA MANUTENÇÃO",
  "SUB ITEM DA MANUTENÇÃO",
  "RESPONSÁVEL EVO",
  "STATUS PROCESSO",
  "DATA PROCESSO",
  "MAPA DA COTAÇÃO",
  "VALOR GASTO",
  "RESPONSABILIDADE DO CUSTO",
  "FORNECEDOR",
  "PREVISÃO DE SAÍDA",
  "OBSERVAÇÃO",
] as const;

// ---------- limpeza ----------

const txt = (v: unknown) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

export const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const chave = (s: string) => semAcento(txt(s));

/** Placa sem hífen/espaço: "PLY-2B50" → "PLY2B50". */
export const normPlaca = (v: string) => txt(v).replace(/[^A-Z0-9]/g, "");
// placa ou código interno de equipamento (ex.: ULE078, ULT2001)
const placaValida = (p: string) => /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,8}$/.test(p);

function normStatus(v: string): Status {
  const s = chave(v);
  if (!s) return "SEM INFO";
  if (s.startsWith("DISP")) return "DISPONIVEL";
  if (s.startsWith("INDISP")) return "INDISPONIVEL";
  if (s.startsWith("SEM RET")) return "SEM RETORNO";
  if (s.startsWith("INAT") || s.startsWith("DESMOB")) return "INATIVO";
  return "SEM INFO";
}

const GRUPOS_CODIGO: Record<string, string> = {
  "01": "Midsky",
  "02": "Sky",
  "04": "Caminhão c/ Munck",
  "05": "Pickup leve",
  "06": "Pickup média",
  "07": "Veículo leve",
  "08": "Carreta",
  "09": "Pickup média",
  "10": "Carreta",
  "11": "Máquinas",
};

/**
 * Padroniza o tipo do veículo. Cada aba escreve de um jeito
 * ("04 - PESADO - MUNCK", "CAMINHÃO GUINDAUTO", "PICAPE LEVE", "CAMINHAO MÉDIO/TOCO"...).
 */
export function classificarTipo(textos: string[]): { tipo: string; grupo: string } {
  const codigo = textos.map(txt).find((t) => /^\d{1,2}\s*-\s*\S/.test(t));
  if (codigo) {
    const cod = codigo.match(/^(\d{1,2})/)![1].padStart(2, "0");
    if (/MIDSKY/.test(codigo)) return { tipo: codigo, grupo: "Midsky" };
    return { tipo: codigo, grupo: GRUPOS_CODIGO[cod] ?? "Outros" };
  }
  const tipo = txt(textos[0] ?? "");
  const t = chave(textos.join(" | "));
  const grupo =
    /MINI SKY|MIDSKY/.test(t) ? "Midsky"
    : /\bSKY\b/.test(t) ? "Sky"
    : /MUNC|GUINDAUTO/.test(t) ? "Caminhão c/ Munck"
    : /CARRETA|REBOQUE|\bSR\//.test(t) ? "Carreta"
    : /RETRO|MAQUINA|TRATOR/.test(t) ? "Máquinas"
    : /ONIBUS|\bVAN\b|SPRINTER|\bHR\b/.test(t) ? "Ônibus e vans"
    : /CAMINH|BASCULANTE|TRUCK|TOCO/.test(t) ? "Caminhão"
    : /(PICK.?UP|PICAPE).*(MEDIA|INTERMEDI|4X4|CD)|HILUX|S10|RANGER|TORO/.test(t) ? "Pickup média"
    : /PICK.?UP|PICAPE|STRADA|SAVEIRO/.test(t) ? "Pickup leve"
    : /VEICULO LEVE|AUTOMOVEL|HATCH|GOL|MOBI|ONIX|POLO|VIRTUS|T CROSS/.test(t) ? "Veículo leve"
    : "Outros";
  return { tipo, grupo };
}

function normModelo(v: string) {
  return txt(v)
    .replace(/^VOLKSWAGE[RN]\//, "VW/")
    .replace(/^VW\.\//, "VW/")
    .replace(/MERCEDES-BEN[SZ]\/|M\.BENZ\//, "MERCEDES-BENZ/");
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
 * Datas vêm como texto, no formato do idioma da planilha
 * (Brasil = dia/mês/ano; EUA = mês/dia/ano). Quando dá para saber pelo número (>12), detecta sozinho.
 */
export function parseData(v: string, ordem: "mdy" | "dmy" = "dmy"): string | null {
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

/** Acha a linha de cabeçalho (a que tem "PLACA") e devolve {cab, objetos}. */
export function tabela(linhas: string[][]) {
  const h = linhas.findIndex((l) => l.some((c) => chave(c ?? "") === "PLACA"));
  if (h < 0) return { cab: [] as string[], objetos: [] as Record<string, string>[], linhaCab: -1 };
  const cab = linhas[h].map((c) => (c ?? "").trim());
  const objetos = linhas.slice(h + 1).map((l) => Object.fromEntries(cab.map((c, i) => [c || `_${i}`, l[i] ?? ""])));
  return { cab, objetos, linhaCab: h };
}

const pegar = (r: Record<string, string>, ...nomes: string[]) => {
  for (const nome of nomes) {
    const alvo = chave(nome);
    const k = Object.keys(r).find((x) => chave(x) === alvo);
    if (k && String(r[k] ?? "").trim()) return String(r[k]).trim();
  }
  return "";
};

export type EntradaPlanilha = {
  cadastro: string[][]; // aba FROTA COMPLETA
  contratos: { nome: string; linhas: string[][] }[]; // abas por contrato
  controle: string[][] | null; // aba CONTROLE DIÁRIO (null se ainda não existe)
};

/**
 * Junta as abas da planilha numa lista de veículos.
 * - Cadastro: FROTA COMPLETA (modelo, proprietário, cliente, valor) + abas de contrato (tipo).
 * - Status: aba CONTROLE DIÁRIO. Quem NÃO está nela conta como DISPONÍVEL.
 *   Se a aba ainda não existe, o status fica "sem informação".
 */
export function montarFrota(entrada: EntradaPlanilha, ordemData: "mdy" | "dmy" = "dmy"): Veiculo[] {
  const cadastro = new Map<string, Record<string, string>>();
  for (const r of tabela(entrada.cadastro).objetos) {
    const p = normPlaca(pegar(r, "PLACA"));
    if (placaValida(p) && !cadastro.has(p)) cadastro.set(p, r);
  }

  const controle = new Map<string, Record<string, string>>();
  if (entrada.controle) {
    for (const r of tabela(entrada.controle).objetos) {
      const p = normPlaca(pegar(r, "PLACA"));
      if (placaValida(p)) controle.set(p, r);
    }
  }

  const contratoDoCliente = (cli: string) => {
    const c = chave(cli);
    return /PARA\b/.test(c) ? "Pará" : /MARANHAO/.test(c) ? "Maranhão" : /AMAPA/.test(c) ? "Amapá" : /CEMIG/.test(c) ? "CEMIG" : "Obras menores";
  };
  // placa que aparece em mais de uma aba de contrato: vale o cliente da aba FROTA COMPLETA
  const abasDaPlaca = new Map<string, string[]>();
  for (const { nome, linhas } of entrada.contratos) {
    for (const r of tabela(linhas).objetos) {
      const p = normPlaca(pegar(r, "PLACA"));
      if (placaValida(p)) abasDaPlaca.set(p, [...(abasDaPlaca.get(p) ?? []), nome]);
    }
  }
  const contratoFinal = (p: string, nomeAba: string) => {
    const abas = abasDaPlaca.get(p) ?? [];
    if (abas.length < 2) return nomeAba;
    const doCadastro = contratoDoCliente(pegar(cadastro.get(p) ?? {}, "CLIENTE"));
    return abas.includes(doCadastro) ? doCadastro : abas[0];
  };

  const vistos = new Set<string>();
  const lista: Veiculo[] = [];
  const montar = (placa: string, contrato: string, linhaAba: Record<string, string> | null) => {
    if (vistos.has(placa)) return;
    vistos.add(placa);
    const cad = cadastro.get(placa) ?? {};
    const celulasAba = linhaAba ? Object.entries(linhaAba).filter(([k]) => chave(k) !== "PLACA").map(([, v]) => v) : [];
    const { tipo, grupo } = classificarTipo([
      ...celulasAba.filter((c) => /^\s*\d{1,2}\s*-/.test(c)),
      linhaAba ? pegar(linhaAba, "TIPO", "TIPO FROTA") : "",
      pegar(cad, "MARCA/MODELO"),
      ...celulasAba,
    ].filter(Boolean));
    const modeloAba = celulasAba.find((c) => /\//.test(c) && !/^\s*\d{1,2}\s*-/.test(c)) ?? "";
    const desmobilizado = celulasAba.some((c) => chave(c).startsWith("DESMOB"));

    const ctl = controle.get(placa);
    let status: Status = entrada.controle ? "DISPONIVEL" : "SEM INFO";
    if (desmobilizado) status = "INATIVO";
    if (ctl) {
      const st = normStatus(pegar(ctl, "STATUS"));
      status = st === "SEM INFO" ? "INDISPONIVEL" : st; // listado sem status = está com problema
    }
    const c = ctl ?? {};
    const item = txt(pegar(c, "ITEM DA MANUTENÇÃO"));
    lista.push({
      placa,
      tipoFrota: tipo,
      grupo,
      modelo: normModelo(pegar(cad, "MARCA/MODELO") || modeloAba || pegar(linhaAba ?? {}, "DESCRIÇÃO")),
      proprietario: txt(pegar(cad, "PROPRIÉTARIO", "PROPRIETÁRIO") || pegar(linhaAba ?? {}, "PROPRIÉTARIO", "PROPRIETÁRIO (ABREV.)")),
      cliente: contrato,
      subcliente: txt(pegar(cad, "CLIENTE") || pegar(linhaAba ?? {}, "CLIENTE")),
      valorMensal: parseValor(pegar(cad, "VALORES", "VALOR")),
      status,
      tipoManutencao: txt(pegar(c, "TIPO DE MANUTENÇÃO")).replace(/^MANUTEN(C|Ç)(A|Ã)O /, ""),
      km: parseValor(pegar(c, "KM ATUAL")),
      origem: txt(pegar(c, "ORIGEM")),
      item,
      sistema: item ? item.split(" - ")[0].trim() : "",
      subItem: txt(pegar(c, "SUB ITEM DA MANUTENÇÃO")),
      responsavel: txt(pegar(c, "RESPONSÁVEL EVO", "RESPONSÁVEL")),
      statusProcesso: txt(pegar(c, "STATUS PROCESSO")),
      dataProcesso: parseData(pegar(c, "DATA PROCESSO"), ordemData),
      mapaCotacao: txt(pegar(c, "MAPA DA COTAÇÃO")),
      valor: parseValor(pegar(c, "VALOR GASTO")),
      responsabilidadeCusto: txt(pegar(c, "RESPONSABILIDADE DO CUSTO")),
      fornecedor: txt(pegar(c, "FORNECEDOR")),
      previsaoSaida: parseData(pegar(c, "PREVISÃO DE SAÍDA"), ordemData),
      observacao: pegar(c, "OBSERVAÇÃO"),
    });
  };

  for (const { nome, linhas } of entrada.contratos) {
    for (const r of tabela(linhas).objetos) {
      const p = normPlaca(pegar(r, "PLACA"));
      if (placaValida(p) && contratoFinal(p, nome) === nome) montar(p, nome, r);
    }
  }
  // veículos que só estão no cadastro geral
  for (const [p, r] of cadastro) {
    montar(p, contratoDoCliente(pegar(r, "CLIENTE")), null);
  }
  return lista;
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
    if (v.status === "INATIVO" || r < 0.015) status = "INATIVO";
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

// ---------- custo de oportunidade (mesma regra do CALENDÁRIO do Power BI) ----------

/** Peso do dia: segunda a sexta = 1, sábado = meio dia, domingo = 0. */
export function pesoDia(iso: string) {
  const d = new Date(iso + "T12:00:00").getDay();
  return d === 0 ? 0 : d === 6 ? 0.5 : 1;
}

const cacheMes = new Map<string, number>();
/** Dias totais do mês = dias úteis + metade dos sábados (ex.: jan/2025 = 24). */
export function diasTotaisMes(iso: string) {
  const ym = iso.slice(0, 7);
  if (!cacheMes.has(ym)) {
    const [y, m] = ym.split("-").map(Number);
    const fim = new Date(y, m, 0).getDate();
    let t = 0;
    for (let d = 1; d <= fim; d++) t += pesoDia(`${ym}-${String(d).padStart(2, "0")}`);
    cacheMes.set(ym, t);
  }
  return cacheMes.get(ym)!;
}

/** Quanto a locação de um veículo "custa" por dia de trabalho no mês da data. */
export const custoDia = (valorMensal: number | null, iso: string) =>
  valorMensal ? (valorMensal / diasTotaisMes(iso)) * pesoDia(iso) : 0;

/** Custo acumulado desde que parou (data do processo) até hoje, dia a dia. */
export function custoAcumulado(valorMensal: number | null, desdeISO: string | null, hojeISO: string) {
  if (!valorMensal || !desdeISO || desdeISO > hojeISO) return 0;
  let total = 0;
  const d = new Date(desdeISO + "T12:00:00");
  for (let i = 0; i < 400; i++) {
    const iso = d.toISOString().slice(0, 10);
    if (iso > hojeISO) break;
    total += custoDia(valorMensal, iso);
    d.setDate(d.getDate() + 1);
  }
  return total;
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
      // valor por dia útil (mesmo que hoje seja domingo, mostra o valor de um dia de trabalho)
      custoDia: v.valorMensal ? v.valorMensal / diasTotaisMes(hojeISO) : 0,
      custoAcumulado: custoAcumulado(v.valorMensal, v.dataProcesso, hojeISO),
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
    custoOportunidadeDia: parados.reduce((s, v) => s + v.custoDia, 0),
    custoOportunidadeAcum: parados.reduce((s, v) => s + v.custoAcumulado, 0),
    locacaoMensal: veiculos.reduce((s, v) => s + (v.valorMensal ?? 0), 0),
    custoPorContrato: [...agrupar(parados, (v) => v.cliente)]
      .map(([nome, vs]) => ({ nome, dia: vs.reduce((s, v) => s + (v as (typeof parados)[number]).custoDia, 0), qtd: vs.length }))
      .sort((a, b) => b.dia - a.dia),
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
