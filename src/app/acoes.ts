"use server";

import { redirect } from "next/navigation";
import { revalidateTag, updateTag } from "next/cache";
import { getUsuario } from "@/lib/auth";
import { CAMPOS_EDITAVEIS, gravarVeiculo, lerFrotaAgora, type CampoEditavel } from "@/lib/sheet";
import { registrarDia } from "@/lib/historico";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };

/** Edição pelo sistema: grava na própria planilha (ela continua sendo a fonte oficial). */
export async function salvarVeiculo(placa: string, campos: Record<string, string>): Promise<Resultado> {
  const usuario = await getUsuario();
  if (!usuario || usuario.papel === "leitor") return { ok: false, erro: "Seu acesso é só de leitura." };

  const limpos: Partial<Record<CampoEditavel, string | number>> = {};
  for (const nome of CAMPOS_EDITAVEIS) {
    if (!(nome in campos)) continue;
    const v = String(campos[nome] ?? "").trim().slice(0, 500);
    if ((nome === "KM ATUAL" || nome === "VALOR GASTO") && v) {
      const n = Number(v.replace(/\./g, "").replace(",", "."));
      if (!Number.isFinite(n) || n < 0) return { ok: false, erro: `Valor inválido em ${nome}.` };
      limpos[nome] = n;
    } else if ((nome === "DATA PROCESSO" || nome === "PREVISÃO DE SAÍDA") && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      return { ok: false, erro: `Data inválida em ${nome}.` };
    } else {
      limpos[nome] = v;
    }
  }

  try {
    await gravarVeiculo(placa, limpos);
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Erro ao gravar" };
  }

  if (isAdminConfigured() && !usuario.local) {
    await createAdminClient()
      .from("alteracoes")
      .insert({ usuario_id: usuario.id, email: usuario.email, placa, campos: limpos });
  }
  updateTag("frota"); // o painel relê a planilha na hora
  return { ok: true, mensagem: "Salvo na planilha." };
}

/** Grava agora a foto do dia (o mesmo que roda sozinho toda noite). */
export async function registrarAgora(): Promise<Resultado> {
  const usuario = await getUsuario();
  if (usuario?.papel !== "admin") return { ok: false, erro: "Só o administrador pode fazer isso." };
  try {
    const { dia, total } = await registrarDia(await lerFrotaAgora());
    revalidateTag("historico", "max");
    return { ok: true, mensagem: `Foto de ${dia.split("-").reverse().join("/")} registrada (${total} veículos).` };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Erro ao registrar" };
  }
}

export async function sair() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
