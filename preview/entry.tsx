import { createRoot } from "react-dom/client";
import Dashboard from "../src/components/Dashboard";
import { montarFrota, type EntradaPlanilha } from "../src/lib/frota";
import snapshot from "./data.json";

const s = snapshot as unknown as { entrada: EntradaPlanilha; lidoEm: string };
createRoot(document.getElementById("root")!).render(
  <Dashboard veiculos={montarFrota(s.entrada)} lidoEm={s.lidoEm} estatico />,
);
