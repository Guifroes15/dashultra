import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "./env";

/** Cliente do Supabase para o servidor (páginas, server actions, rotas). */
export async function createClient() {
  const cookieStore = await cookies();
  const env = getSupabaseEnv();
  if (!env) throw new Error("Supabase não configurado (.env.local)");

  return createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // chamado durante a renderização: o proxy.ts já renova a sessão
        }
      },
    },
  });
}

/** Usuário logado, verificado no servidor. null se não houver sessão. */
export async function getSessao() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;
  return { id: claims.sub as string, email: (claims.email as string) ?? "" };
}
