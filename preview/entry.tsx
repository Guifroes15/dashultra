import { createRoot } from "react-dom/client";
import Dashboard from "../src/components/Dashboard";
import { ABAS_CONTRATO, montarFrota, type EntradaPlanilha } from "../src/lib/frota";
import snapshot from "./data.json";

type Bruto = { entrada: Omit<EntradaPlanilha, "contratos"> & { contratos: { aba: string; linhas: string[][] }[] }; lidoEm: string };
const s = snapshot as unknown as Bruto;
const contratos = ABAS_CONTRATO.map((c) => ({ nome: c.nome, linhas: s.entrada.contratos.find((x) => x.aba === c.aba)?.linhas ?? [] }));
createRoot(document.getElementById("root")!).render(
  <Dashboard veiculos={montarFrota({ ...s.entrada, contratos })} lidoEm={s.lidoEm} estatico />,
);
