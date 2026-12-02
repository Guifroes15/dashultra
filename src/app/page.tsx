import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getUsuario } from "@/lib/auth";
import { lerFrota, lerGabarito } from "@/lib/sheet";
import { lerHistorico } from "@/lib/historico";
import Dashboard from "@/components/Dashboard";

export default function Page() {
  return (
    <Suspense fallback={<Carregando />}>
      <Painel />
    </Suspense>
  );
}

async function Painel() {
  const usuario = await getUsuario();
  if (!usuario) redirect("/login");
  if (usuario.trocarSenha) redirect("/trocar-senha");

  const podeEditar = usuario.papel !== "leitor";
  const [{ veiculos, lidoEm, erro }, gabarito, historico] = await Promise.all([
    lerFrota(),
    podeEditar ? lerGabarito() : Promise.resolve(null),
    lerHistorico(),
  ]);

  return (
    <Dashboard
      veiculos={veiculos}
      lidoEm={lidoEm}
      erro={erro}
      usuario={{ nome: usuario.nome, email: usuario.email, papel: usuario.papel, local: usuario.local }}
      historico={historico}
      gabarito={gabarito}
    />
  );
}

function Carregando() {
  return (
    <div className="loading">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/ultra-icone.png" alt="" width={44} height={44} />
      <p>Carregando a frota…</p>
    </div>
  );
}
