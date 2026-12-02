// Cria (ou promove) o administrador do painel.
// Uso: node --env-file=.env.local scripts/criar-admin.mjs email@empresa.com "Nome da Pessoa" [https://endereco-do-painel]
// A senha provisória vai para a área de transferência (não aparece na tela).
import { createClient } from "@supabase/supabase-js";
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const [email, nome = "", endereco = process.env.PAINEL_URL ?? ""] = process.argv.slice(2);
if (!email) {
  console.error('Uso: node --env-file=.env.local scripts/criar-admin.mjs email@empresa.com "Nome"');
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Preencha NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY no .env.local");
  process.exit(1);
}
const admin = createClient(url, secret, { auth: { persistSession: false } });
const abc = "abcdefghjkmnpqrstuvwxyz23456789";
const s = [...randomBytes(8)].map((b) => abc[b % abc.length]).join("");
const senha = `Ultra-${s.slice(0, 4)}-${s.slice(4)}`;

const lista = await admin.auth.admin.listUsers({ perPage: 1000 });
let user = lista.data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
if (user) {
  await admin.auth.admin.updateUserById(user.id, { password: senha });
} else {
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) {
    console.error("Erro ao criar:", error.message);
    process.exit(1);
  }
  user = data.user;
}
const { error } = await admin
  .from("perfis")
  .upsert({ id: user.id, email: email.toLowerCase(), nome: nome || null, papel: "admin", trocar_senha: true });
if (error) {
  console.error("Erro ao salvar o perfil (a migration foi rodada?):", error.message);
  process.exit(1);
}
const msg = `Acesso de administrador ao painel de frota da Ultra.\n${endereco ? `Endereço: ${endereco}\n` : ""}E-mail: ${email}\nSenha provisória: ${senha}\nNo primeiro acesso você vai criar sua própria senha.`;
try {
  execSync("pbcopy", { input: msg });
  console.log(`Administrador pronto: ${email}. A mensagem com a senha provisória foi COPIADA. É só colar e enviar.`);
} catch {
  console.log(`Administrador pronto: ${email}. Não consegui copiar; gere uma nova senha pela página Usuários depois de entrar.`);
}
