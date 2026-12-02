"use server";

import { updateTag } from "next/cache";
import { getUsuario, senhaProvisoria, type Papel } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export type RespostaUsuario = { ok: true; senha?: string; email?: string; mensagem?: string } | { ok: false; erro: string };

const PAPEIS: Papel[] = ["admin", "editor", "leitor"];

async function exigirAdmin() {
  const u = await getUsuario();
  if (u?.papel !== "admin" || u.local) throw new Error("Só o administrador pode gerenciar acessos.");
  return u;
}

/** Libera um novo e-mail: cria a conta com senha provisória (troca obrigatória no 1º acesso). */
export async function liberarAcesso(_: RespostaUsuario | null, form: FormData): Promise<RespostaUsuario> {
  try {
    await exigirAdmin();
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const nome = String(form.get("nome") ?? "").trim().slice(0, 80);
    const papel = String(form.get("papel")) as Papel;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, erro: "E-mail inválido." };
    if (!PAPEIS.includes(papel)) return { ok: false, erro: "Escolha o tipo de acesso." };

    const admin = createAdminClient();
    const senha = senhaProvisoria();
    const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error || !data.user) {
      return { ok: false, erro: error?.message.includes("already") ? "Esse e-mail já tem acesso." : "Não foi possível criar o acesso." };
    }
    const { error: e2 } = await admin.from("perfis").insert({ id: data.user.id, email, nome: nome || null, papel, trocar_senha: true });
    if (e2) {
      await admin.auth.admin.deleteUser(data.user.id);
      return { ok: false, erro: "Não foi possível salvar o perfil." };
    }
    updateTag("usuarios");
    return { ok: true, senha, email };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Erro" };
  }
}

export async function mudarPapel(id: string, papel: Papel): Promise<RespostaUsuario> {
  try {
    const eu = await exigirAdmin();
    if (!PAPEIS.includes(papel)) return { ok: false, erro: "Papel inválido." };
    if (id === eu.id && papel !== "admin") return { ok: false, erro: "Você não pode tirar o próprio acesso de administrador." };
    await createAdminClient().from("perfis").update({ papel }).eq("id", id);
    updateTag("usuarios");
    return { ok: true, mensagem: "Acesso atualizado." };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Erro" };
  }
}

/** Gera uma nova senha provisória (para quem esqueceu a senha). */
export async function novaSenha(id: string): Promise<RespostaUsuario> {
  try {
    await exigirAdmin();
    const admin = createAdminClient();
    const senha = senhaProvisoria();
    const { data, error } = await admin.auth.admin.updateUserById(id, { password: senha });
    if (error) return { ok: false, erro: "Não foi possível gerar a senha." };
    await admin.from("perfis").update({ trocar_senha: true }).eq("id", id);
    return { ok: true, senha, email: data.user?.email ?? "" };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Erro" };
  }
}

export async function removerAcesso(id: string): Promise<RespostaUsuario> {
  try {
    const eu = await exigirAdmin();
    if (id === eu.id) return { ok: false, erro: "Você não pode remover o próprio acesso." };
    await createAdminClient().auth.admin.deleteUser(id); // o perfil some junto
    updateTag("usuarios");
    return { ok: true, mensagem: "Acesso removido." };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Erro" };
  }
}
