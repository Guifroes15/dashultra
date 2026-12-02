import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUsuario } from "@/lib/auth";
import { isAdminConfigured, createAdminClient } from "@/lib/supabase/admin";
import Usuarios, { type LinhaUsuario, type LinhaAlteracao } from "./Usuarios";

export default function UsuariosPage() {
  return (
    <div className="plain">
      <header className="plain-bar">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/ultra-logo-branco.png" alt="Grupo Ultra Engenharia" className="plain-logo" />
        <Link href="/" className="btn ghost">← Voltar ao painel</Link>
      </header>
      <main className="plain-main">
        <Suspense fallback={<p className="muted">Carregando…</p>}>
          <Conteudo />
        </Suspense>
      </main>
    </div>
  );
}

async function Conteudo() {
  const eu = await getUsuario();
  if (!eu) redirect("/login");
  if (eu.papel !== "admin") redirect("/");
  if (eu.local || !isAdminConfigured()) {
    return (
      <section className="block">
        <h2>Usuários</h2>
        <p className="muted" style={{ marginTop: 12 }}>
          O controle de acessos funciona depois que o Supabase estiver configurado (ver SETUP.md).
        </p>
      </section>
    );
  }

  const admin = createAdminClient();
  const [{ data: perfis }, { data: contas }, { data: alteracoes }] = await Promise.all([
    admin.from("perfis").select("id, email, nome, papel, trocar_senha, criado_em").order("criado_em"),
    admin.auth.admin.listUsers({ perPage: 1000 }),
    admin.from("alteracoes").select("id, em, email, placa, campos").order("em", { ascending: false }).limit(30),
  ]);
  const ultimoAcesso = new Map((contas?.users ?? []).map((u) => [u.id, u.last_sign_in_at ?? null]));

  const linhas: LinhaUsuario[] = (perfis ?? []).map((p) => ({
    id: p.id,
    email: p.email,
    nome: p.nome ?? "",
    papel: p.papel,
    pendente: p.trocar_senha,
    ultimoAcesso: ultimoAcesso.get(p.id) ?? null,
    souEu: p.id === eu.id,
  }));
  const log: LinhaAlteracao[] = (alteracoes ?? []).map((a) => ({
    id: a.id,
    em: a.em,
    email: a.email ?? "",
    placa: a.placa,
    campos: Object.keys(a.campos ?? {}),
  }));

  return <Usuarios linhas={linhas} alteracoes={log} />;
}
