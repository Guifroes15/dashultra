import "server-only";
import Papa from "papaparse";
import { cacheLife, cacheTag } from "next/cache";
import { ABA_CADASTRO, ABA_CONTROLE, ABAS_CONTRATO, COLUNAS_CONTROLE, montarFrota, normPlaca, tabela, type Gabarito, type Veiculo } from "./frota";
import { GABARITO_PADRAO } from "./gabarito-padrao";
import { googleConfigurado, tokenGoogle } from "./google";

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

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
    if (res.status === 400) return []; // aba não existe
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

/**
 * Lê uma aba que pode não existir. Pelo link público, o Google devolve a PRIMEIRA aba
 * quando o nome não existe; por isso conferimos se o cabeçalho tem a coluna esperada.
 */
async function lerAbaOpcional(aba: string, colunaObrigatoria: string): Promise<string[][] | null> {
  const linhas = await lerAba(aba).catch(() => []);
  const temColuna = linhas.slice(0, 5).some((l) => l.some((c) => semAcento(c ?? "") === semAcento(colunaObrigatoria)));
  return temColuna ? linhas : null;
}

/** Leitura sem cache (usada pela foto diária e logo depois de gravar). */
export async function lerFrotaAgora(): Promise<Veiculo[]> {
  const [cadastro, controle, ...contratos] = await Promise.all([
    lerAba(ABA_CADASTRO),
    lerAbaOpcional(ABA_CONTROLE, "STATUS"),
    ...ABAS_CONTRATO.map((c) => lerAba(c.aba).catch(() => [] as string[][])),
  ]);
  const ordem = process.env.SHEET_DATE_ORDER === "mdy" ? "mdy" : "dmy";
  return montarFrota(
    { cadastro, controle, contratos: ABAS_CONTRATO.map((c, i) => ({ nome: c.nome, linhas: contratos[i] })) },
    ordem,
  );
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

/** Opções do formulário: aba GABARITO da planilha, se existir; senão as listas padrão. */
export async function lerGabarito(): Promise<Gabarito> {
  "use cache";
  cacheLife("hours");
  cacheTag("gabarito");
  const linhas = await lerAbaOpcional("GABARITO", "RESUMO");
  if (!linhas) return GABARITO_PADRAO;
  const h = linhas.findIndex((l) => l.some((c) => semAcento(c ?? "") === "RESUMO"));
  const cab = linhas[h].map((c) => (c ?? "").trim());
  const coluna = (nome: string, padrao: string[]) => {
    const i = cab.findIndex((x) => semAcento(x) === semAcento(nome));
    if (i < 0) return padrao;
    const v = [...new Set(linhas.slice(h + 1).map((l) => (l[i] ?? "").replace(/\s+/g, " ").trim()).filter(Boolean))];
    return v.length ? v : padrao;
  };
  return {
    status: coluna("STATUS", GABARITO_PADRAO.status),
    tiposManutencao: coluna("TIPO DE MANUTENÇÃO", GABARITO_PADRAO.tiposManutencao),
    itens: coluna("RESUMO", GABARITO_PADRAO.itens),
    origens: coluna("ORIGEM", GABARITO_PADRAO.origens),
    etapas: coluna("COTAÇÃO", GABARITO_PADRAO.etapas),
  };
}

/** Colunas que podem ser editadas pelo sistema (cabeçalho da aba CONTROLE DIÁRIO). */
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

/**
 * Grava a situação de um veículo na aba CONTROLE DIÁRIO.
 * Se a placa já está lá, atualiza a linha; se não está, acrescenta uma linha nova.
 */
export async function gravarVeiculo(placa: string, campos: Partial<Record<CampoEditavel, string | number>>) {
  const token = await tokenGoogle();
  if (!token) throw new Error("Para editar pelo sistema é preciso configurar a conta-robô do Google.");
  const linhas = await lerAbaOpcional(ABA_CONTROLE, "STATUS");
  if (!linhas) throw new Error(`Crie a aba "${ABA_CONTROLE}" na planilha (ver SETUP.md) para poder editar pelo sistema.`);
  const { cab, linhaCab } = tabela(linhas);
  const colPlaca = cab.findIndex((c) => semAcento(c) === "PLACA");
  const idx = linhas.findIndex((l, i) => i > linhaCab && normPlaca(l[colPlaca] ?? "") === normPlaca(placa));
  const api = `https://sheets.googleapis.com/v4/spreadsheets/${idPlanilha()}`;
  const aba = `'${ABA_CONTROLE}'`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  if (idx < 0) {
    // placa nova no controle: monta a linha inteira na ordem do cabeçalho
    const linha = cab.map((c) => {
      if (semAcento(c) === "PLACA") return placa;
      const k = Object.keys(campos).find((n) => semAcento(n) === semAcento(c)) as CampoEditavel | undefined;
      return k ? campos[k] ?? "" : "";
    });
    const res = await fetch(`${api}/values/${encodeURIComponent(`${aba}!A${linhaCab + 1}`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
      method: "POST",
      headers,
      body: JSON.stringify({ values: [linha] }),
    });
    if (!res.ok) throw new Error(`Não consegui gravar na planilha (Google respondeu ${res.status}). A conta-robô tem permissão de Editor?`);
    return;
  }

  const data = Object.entries(campos).map(([nome, valor]) => {
    const col = cab.findIndex((c) => semAcento(c) === semAcento(nome));
    if (col < 0) throw new Error(`A coluna "${nome}" não existe na aba ${ABA_CONTROLE}.`);
    return { range: `${aba}!${letra(col)}${idx + 1}`, values: [[valor ?? ""]] };
  });
  const res = await fetch(`${api}/values:batchUpdate`, {
    method: "POST",
    headers,
    // USER_ENTERED: a planilha interpreta datas e números como se alguém tivesse digitado
    body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }),
  });
  if (!res.ok) throw new Error(`Não consegui gravar na planilha (Google respondeu ${res.status}). A conta-robô tem permissão de Editor?`);
}

/** Cabeçalho sugerido para a aba de controle (usado no SETUP). */
export const CABECALHO_CONTROLE = COLUNAS_CONTROLE.join("\t");
