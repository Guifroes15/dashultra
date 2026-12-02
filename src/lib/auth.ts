import "server-only";
import { isSupabaseConfigured } from "./supabase/env";
import { createAdminClient } from "./supabase/admin";
import { getSessao } from "./supabase/server";

export type Papel = "admin" | "editor" | "leitor";
export type Usuario = { id: string; email: string; nome: string; papel: Papel; trocarSenha: boolean; local?: boolean };

export const NOME_PAPEL: Record<Papel, string> = { admin: "Administrador", editor: "Editor", leitor: "Leitor" };

/**
 * Quem está usando o painel agora (lido no servidor).
 * - Sem Supabase configurado (só no seu computador): "modo local", sem login.
 * - Na internet (Vercel) o Supabase é obrigatório: nunca abre sem login.
 */
export async function getUsuario(): Promise<Usuario | null> {
  if (!isSupabaseConfigured()) {
    if (process.env.VERCEL) throw new Error("Supabase não configurado: o painel não abre sem login na internet.");
    return { id: "local", email: "", nome: "Modo local", papel: "admin", trocarSenha: false, local: true };
  }
  const sessao = await getSessao();
  if (!sessao) return null;
  const { data } = await createAdminClient()
    .from("perfis")
    .select("nome, papel, trocar_senha")
    .eq("id", sessao.id)
    .maybeSingle();
  if (!data) return null; // tem conta mas não foi liberado: sem acesso
  return {
    id: sessao.id,
    email: sessao.email,
    nome: data.nome || sessao.email,
    papel: data.papel as Papel,
    trocarSenha: data.trocar_senha,
  };
}

/** Gera uma senha provisória fácil de ditar, ex.: Ultra-k7mq-4tzp */
export function senhaProvisoria() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const s = [...bytes].map((b) => abc[b % abc.length]).join("");
  return `Ultra-${s.slice(0, 4)}-${s.slice(4)}`;
}
