import { createRoot } from "react-dom/client";
import Dashboard from "../src/components/Dashboard";
import { normalizar } from "../src/lib/frota";
import snapshot from "./data.json";

const s = snapshot as { rows: Record<string, string>[]; lidoEm: string };
createRoot(document.getElementById("root")!).render(
  <Dashboard veiculos={normalizar(s.rows)} lidoEm={s.lidoEm} estatico />,
);
