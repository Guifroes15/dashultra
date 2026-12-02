import "server-only";
import Papa from "papaparse";
import { cacheLife, cacheTag } from "next/cache";
import { normalizar, type Gabarito, type Veiculo } from "./frota";
import { googleConfigurado, tokenGoogle } from "./google";

const ABA_FROTA = process.env.SHEET_TAB ?? "BASE OP";
const ABA_GABARITO = "GABARITO";

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

function idPlanilha() {
  const id = process.env.SHEET_ID;
  if (!id) throw new Error("SHEET_ID não configurado");
  return id;
}

/** Lê uma aba inteira como linhas de texto (como aparecem na tela). */
async function lerAba(aba: string): Promise<string[][]> {
  const id = idPlanilha();
  const token = await tokenGoogle();
  if (token) {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(`'${aba}'`)}?valueRenderOption=FORMATTED_VALUE`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`Google respondeu ${res.status}. A planilha está compartilhada com a conta-robô?`);
    const json = (await res.json()) as { values?: string[][] };
    return json.values ?? [];
  }
  // Sem conta-robô: usa o link "qualquer pessoa com o link pode ver".
  const url = `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(aba)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Google respondeu ${res.status}`);
  const csv = await res.text();
  if (csv.trimStart().startsWith("<")) {
    throw new Error("A planilha não está acessível. Configure a conta-robô ou compartilhe por link.");
  }
  return Papa.parse<string[]>(csv, { skipEmptyLines: false }).data;
}

/** Acha a linha do cabeçalho (a que tem "PLACA") e devolve objetos {coluna: valor}. */
function paraObjetos(linhas: string[][], marcador = "PLACA") {
  const h = linhas.findIndex((l) => l.some((c) => semAcento(c ?? "") === marcador));
  if (h < 0) return { cab: [] as string[], linhaCab: -1, objetos: [] as Record<string, string>[] };
  const cab = linhas[h].map((c) => (c ?? "").trim());
  const objetos = linhas.slice(h + 1).map((l) => Object.fromEntries(cab.map((c, i) => [c, l[i] ?? ""])));
  return { cab, linhaCab: h, objetos };
}

/** Leitura sem cache (usada pela foto diária e logo depois de gravar). */
export async function lerFrotaAgora(): Promise<Veiculo[]> {
  const { objetos } = paraObjetos(await lerAba(ABA_FROTA));
  const ordem = process.env.SHEET_DATE_ORDER === "dmy" ? "dmy" : "mdy";
  return normalizar(objetos, ordem);
}

/** Leitura usada pelo painel: relê a planilha no máximo ~1x por minuto. */
export async function lerFrota(): Promise<{ veiculos: Veiculo[]; lidoEm: string; erro?: string; fonte: "conta-robo" | "link" }> {
  "use cache";
  cacheLife("minutes");
  cacheTag("frota");
  const fonte = googleConfigurado() ? "conta-robo" : "link";
  const lidoEm = new Date().toISOString();
  try {
    return { veiculos: await lerFrotaAgora(), lidoEm, fonte };
  } catch (e) {
    return { veiculos: [], lidoEm, fonte, erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Opções da aba GABARITO (as mesmas listas da planilha), para o formulário de edição. */
export async function lerGabarito(): Promise<Gabarito | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("gabarito");
  try {
    const linhas = await lerAba(ABA_GABARITO);
    const { cab, objetos } = paraObjetos(linhas, "STATUS");
    const coluna = (nome: string) => {
      const c = cab.find((x) => semAcento(x) === semAcento(nome));
      if (!c) return [];
      return [...new Set(objetos.map((o) => (o[c] ?? "").replace(/\s+/g, " ").trim()).filter(Boolean))];
    };
    return {
      status: coluna("STATUS"),
      tiposManutencao: coluna("TIPO DE MANUTENÇÃO"),
      itens: coluna("RESUMO"),
      origens: coluna("ORIGEM"),
      etapas: coluna("COTAÇÃO"),
    };
  } catch {
    return null;
  }
}

/** Colunas que podem ser editadas pelo sistema (nomes do cabeçalho da BASE OP). */
export const CAMPOS_EDITAVEIS = [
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
export type CampoEditavel = (typeof CAMPOS_EDITAVEIS)[number];

const letra = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** Grava os campos de um veículo na linha da placa, na própria planilha. */
export async function gravarVeiculo(placa: string, campos: Partial<Record<CampoEditavel, string | number>>) {
  const token = await tokenGoogle();
  if (!token) throw new Error("Para editar pelo sistema é preciso configurar a conta-robô do Google.");
  const linhas = await lerAba(ABA_FROTA);
  const { cab, linhaCab } = paraObjetos(linhas);
  const colPlaca = cab.findIndex((c) => semAcento(c) === "PLACA");
  const idx = linhas.findIndex((l, i) => i > linhaCab && semAcento(l[colPlaca] ?? "") === semAcento(placa));
  if (idx < 0) throw new Error(`Placa ${placa} não encontrada na planilha.`);

  const data = Object.entries(campos).map(([nome, valor]) => {
    const col = cab.findIndex((c) => semAcento(c) === semAcento(nome));
    if (col < 0) throw new Error(`Coluna "${nome}" não encontrada na planilha.`);
    return { range: `'${ABA_FROTA}'!${letra(col)}${idx + 1}`, values: [[valor ?? ""]] };
  });

  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${idPlanilha()}/values:batchUpdate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    // USER_ENTERED: a planilha interpreta datas e números como se alguém tivesse digitado
    body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }),
  });
  if (!res.ok) throw new Error(`Não consegui gravar na planilha (Google respondeu ${res.status}). A conta-robô tem permissão de Editor?`);
}
