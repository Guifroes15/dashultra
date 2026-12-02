/**
 * Lê as variáveis públicas do Supabase.
 * Retorna null enquanto o projeto ainda não foi configurado,
 * para o app abrir com um aviso em vez de quebrar.
 */
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

export function isSupabaseConfigured() {
  return getSupabaseEnv() !== null;
}
