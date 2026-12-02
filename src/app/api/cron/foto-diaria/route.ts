import { revalidateTag } from "next/cache";
import { lerFrotaAgora } from "@/lib/sheet";
import { registrarDia } from "@/lib/historico";

/**
 * Foto diária da frota. A Vercel chama este endereço toda noite (ver vercel.json)
 * enviando a CRON_SECRET; sem ela, ninguém de fora consegue disparar.
 */
export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return Response.json({ ok: false, erro: "não autorizado" }, { status: 401 });
  }
  try {
    const resultado = await registrarDia(await lerFrotaAgora());
    revalidateTag("historico", "max");
    return Response.json({ ok: true, ...resultado });
  } catch (e) {
    return Response.json({ ok: false, erro: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
