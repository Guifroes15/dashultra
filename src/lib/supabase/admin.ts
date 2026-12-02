import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

/**
 * Cliente com a chave secreta: ignora as regras RLS.
 * Usado SÓ no servidor. Nunca importar em componente "use client".
 */
export function createAdminClient() {
  const env = getSupabaseEnv();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!env || !secret) throw new Error("SUPABASE_SECRET_KEY não configurada no .env.local");
  return createClient(env.url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function isAdminConfigured() {
  return Boolean(getSupabaseEnv() && process.env.SUPABASE_SECRET_KEY);
}
