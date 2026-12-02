"use server";

import { redirect } from "next/navigation";
import { getUsuario } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function trocarSenha(_: string | null, form: FormData): Promise<string | null> {
  const usuario = await getUsuario();
  if (!usuario || usuario.local) redirect("/login");
  const senha = String(form.get("senha") ?? "");
  const confirma = String(form.get("confirma") ?? "");
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (senha !== confirma) return "As duas senhas não são iguais.";
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) return "Não foi possível trocar a senha. Tente outra.";
  await createAdminClient().from("perfis").update({ trocar_senha: false }).eq("id", usuario.id);
  redirect("/");
}
