// Gera preview/dist/index.html: o painel inteiro num arquivo só, com os dados da planilha de agora.
import { build } from "esbuild";
import Papa from "papaparse";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const id = process.env.SHEET_ID;
if (!id) throw new Error("Rode com: node --env-file=.env.local preview/build.mjs");
const lerAba = async (aba) => {
  const url = `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(aba)}`;
  const csv = await (await fetch(url)).text();
  return Papa.parse(csv, { skipEmptyLines: false }).data;
};
// nomes das abas; o nome de cada frota vem de ABAS_CONTRATO (src/lib/frota.ts) na hora de montar
const ABAS = ["FROTA PARÁ", "FROTA MARANHÃO", "FROTA AMAPÁ", "FROTA CEMIG", "OBRAS MENORES"];
const cadastro = await lerAba("FROTA COMPLETA");
const contratos = [];
for (const aba of ABAS) contratos.push({ aba, linhas: await lerAba(aba) });
let controle = await lerAba("CONTROLE DIÁRIO");
// pelo link, uma aba inexistente devolve a 1ª aba: só vale se tiver a coluna STATUS
if (!controle.slice(0, 5).some((l) => l.some((c) => c.trim().toUpperCase() === "STATUS"))) controle = null;
writeFileSync("preview/data.json", JSON.stringify({ entrada: { cadastro, contratos, controle }, lidoEm: new Date().toISOString() }));
const data = cadastro;

const out = await build({
  entryPoints: ["preview/entry.tsx"],
  bundle: true, minify: true, write: false, format: "iife",
  jsx: "automatic", target: "es2020",
  define: { "process.env.NODE_ENV": '"production"' },
  alias: { "next/navigation": "./preview/next-navigation-shim.ts", "@/app/acoes": "./preview/acoes-shim.ts", "@": "./src" },
  logLevel: "warning",
});
let js = out.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
// logos embutidos no próprio HTML (a prévia é um arquivo só)
for (const nome of ["ultra-logo-branco", "ultra-logo-preto", "ultra-icone"]) {
  const b64 = readFileSync(`public/brand/${nome}.png`).toString("base64");
  js = js.replaceAll(`/brand/${nome}.png`, `data:image/png;base64,${b64}`);
}
const css = readFileSync("src/app/globals.css", "utf8");
const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ultra · Gestão de Frota</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700;800&display=swap">
<style>:root{--font-brand:"Montserrat"}
${css}</style></head>
<body><div id="root"><p style="padding:40px;color:#7d8694">Carregando painel…</p></div>
<script>${js}</script></body></html>`;
mkdirSync("preview/dist", { recursive: true });
writeFileSync("preview/dist/index.html", html);
console.log("ok", (html.length / 1024).toFixed(0) + " KB", data.length + " linhas no cadastro", controle ? "· com CONTROLE DIÁRIO" : "· sem CONTROLE DIÁRIO");
