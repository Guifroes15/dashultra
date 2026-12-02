"use server";

import { redirect } from "next/navigation";
import { getUsuario } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Resposta "OK" = senha salva; o formulário recarrega a página inicial do zero. */
export async function trocarSenha(_: string | null, form: FormData): Promise<string | null> {
  const usuario = await getUsuario();
  if (!usuario || usuario.local) redirect("/login");
  if (!usuario.trocarSenha) return "OK"; // já trocou (ex.: clicou duas vezes)

  const senha = String(form.get("senha") ?? "");
  const confirma = String(form.get("confirma") ?? "");
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (senha !== confirma) return "As duas senhas não são iguais.";

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: senha });
  // "senha igual à atual" não é problema: segue em frente
  if (error && !/different from the old|same_password/i.test(`${error.message} ${error.code ?? ""}`)) {
    return "Não foi possível trocar a senha. Tente outra.";
  }
  const { error: e2 } = await createAdminClient().from("perfis").update({ trocar_senha: false }).eq("id", usuario.id);
  if (e2) return "A senha foi trocada, mas houve um erro ao concluir. Tente de novo.";
  return "OK";
}
