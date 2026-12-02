import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient, isAdminConfigured } from "./supabase/admin";
import type { RegistroDia, Status, Veiculo } from "./frota";

/** Data de hoje no horário de Brasília (aaaa-mm-dd). */
export function hojeBrasil() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/** Guarda a "foto" da frota de hoje (uma linha por placa). Rodar de novo no mesmo dia só atualiza. */
export async function registrarDia(veiculos: Veiculo[]) {
  if (!isAdminConfigured()) throw new Error("Supabase não configurado");
  const dia = hojeBrasil();
  const linhas = veiculos.map((v) => ({
    dia,
    placa: v.placa,
    status: v.status,
    cliente: v.cliente,
    grupo: v.grupo,
    sistema: v.sistema || null,
    status_processo: v.statusProcesso || null,
    valor: v.valor,
    data_processo: v.dataProcesso,
    previsao_saida: v.previsaoSaida,
    registrado_em: new Date().toISOString(),
  }));
  const { error } = await createAdminClient().from("frota_diaria").upsert(linhas, { onConflict: "dia,placa" });
  if (error) throw new Error(error.message);
  return { dia, total: linhas.length };
}

/** Histórico dos últimos dias (para setas e gráficos de evolução). */
export async function lerHistorico(dias = 60): Promise<RegistroDia[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("historico");
  if (!isAdminConfigured()) return [];
  const desde = new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10);
  const { data, error } = await createAdminClient()
    .from("frota_diaria")
    .select("dia, placa, status")
    .gte("dia", desde)
    .order("dia")
    .limit(20000);
  if (error) return [];
  return (data ?? []).map((r) => ({ dia: r.dia as string, placa: r.placa as string, status: r.status as Status }));
}
