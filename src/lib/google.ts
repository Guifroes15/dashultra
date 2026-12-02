import "server-only";
import { JWT } from "google-auth-library";

/**
 * "Conta-robô" do Google (conta de serviço).
 * Com ela a planilha pode ficar PRIVADA: basta compartilhar com o e-mail da conta-robô.
 * Também é ela que grava as edições feitas pelo sistema.
 */
let jwt: JWT | null = null;

export function googleConfigurado() {
  return Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY);
}

export async function tokenGoogle(): Promise<string | null> {
  if (!googleConfigurado()) return null;
  jwt ??= new JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    // na Vercel a chave costuma vir com "\n" escritos; aqui viram quebras de linha de verdade
    key: process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const { token } = await jwt.getAccessToken();
  return token ?? null;
}
