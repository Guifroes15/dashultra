import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getUsuario } from "@/lib/auth";
import FormSenha from "./FormSenha";

export default function TrocarSenhaPage() {
  return (
    <main className="auth">
      <section className="auth-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/ultra-logo-branco.png" alt="Grupo Ultra Engenharia" className="auth-logo" />
        <h1>Crie sua senha</h1>
        <Suspense fallback={<p className="auth-dica">Carregando…</p>}>
          <Saudacao />
        </Suspense>
        <FormSenha />
      </section>
    </main>
  );
}

async function Saudacao() {
  const usuario = await getUsuario();
  if (!usuario || usuario.local) redirect("/login");
  return <p className="auth-dica">Olá, {usuario.nome}. Este é seu primeiro acesso: troque a senha provisória por uma só sua.</p>;
}
