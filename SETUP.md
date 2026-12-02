# Gestão de Frota · Ultra: como colocar no ar

O painel funciona assim:

```
Pessoa preenche o Google Sheets todo dia  ← FORMA PRINCIPAL
        │            ▲
        │            └── (opcional) Editor atualiza pelo painel → grava na MESMA planilha
        ▼
Painel lê a planilha a cada ~1 min
        │
        ▼
Toda noite (23h de Brasília) guarda uma "foto" da frota no banco → histórico, setas ▲▼ e evolução
```

Sem nada configurado, o painel já roda **no seu computador** (`npm run dev`), lendo a planilha pelo link e **sem login**.
Para colocar na internet, faça os 4 passos abaixo **nesta ordem**.

---

## Passo 1 · Supabase (login, acessos e histórico)

1. Entre em https://supabase.com → **New project**. Nome: `frota-ultra`. Região: **South America (São Paulo)**. Guarde a senha do banco num lugar seguro (não precisa colar em lugar nenhum).
2. Menu lateral → **SQL Editor** → **New query** → cole TODO o conteúdo do arquivo `supabase/migrations/20261202000000_inicio.sql` → **Run**. Deve aparecer "Success".
3. Menu lateral → **Authentication → Sign In / Providers** → desligue **"Allow new users to sign up"** (só o administrador libera acessos).
4. Menu lateral → **Project Settings → API Keys**. Você vai precisar de:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **Publishable key** → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - **Secret key** → `SUPABASE_SECRET_KEY` (⚠️ secreta: nunca mande por WhatsApp/e-mail)

Cole os três no arquivo `.env.local` (copie o `.env.example` se ainda não tiver).

## Passo 2 · Conta-robô do Google (planilha privada + edição pelo sistema)

1. Entre em https://console.cloud.google.com → crie um projeto `frota-ultra`.
2. Pesquise **"Google Sheets API"** → **Ativar**.
3. Menu → **IAM e administrador → Contas de serviço → Criar conta de serviço**. Nome: `painel-frota`. Pode pular as permissões → **Concluir**.
4. Clique na conta criada → aba **Chaves → Adicionar chave → Criar nova chave → JSON**. Um arquivo `.json` será baixado.
5. Desse arquivo, copie:
   - `client_email` → `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `private_key` (o texto inteiro, com `-----BEGIN...`) → `GOOGLE_PRIVATE_KEY`
6. Na planilha **DADOS JAIR BI** → **Compartilhar** → cole o `client_email` → permissão **Editor** → Enviar.
7. Depois que tudo estiver funcionando, a planilha pode voltar a ser **restrita** (tirar o "qualquer pessoa com o link").

> Sem a conta-robô o painel continua lendo pelo link público, mas **não consegue gravar** as edições feitas pelo sistema.

## Passo 3 · Criar o administrador (seu amigo)

No terminal, dentro da pasta do projeto:

```bash
node --env-file=.env.local scripts/criar-admin.mjs email-dele@empresa.com "Nome Dele"
```

A mensagem com a senha provisória fica **copiada** (não aparece na tela). É só colar e mandar para ele.
No primeiro acesso ele cria a própria senha. Daí em diante ele libera os outros e-mails pela página **Usuários e acessos**.

| Acesso | O que pode |
|---|---|
| Administrador | tudo + liberar/bloquear pessoas + registrar a foto do dia |
| Editor | ver tudo + atualizar veículos pelo painel |
| Leitor | só ver |

## Passo 4 · Publicar na Vercel

1. Suba o projeto para um repositório **privado** no GitHub.
2. Na Vercel → **Add New → Project** → importe o repositório.
3. Em **Environment Variables**, cadastre as mesmas variáveis do `.env.local`, e mais:
   - `CRON_SECRET` → um texto longo e aleatório (ex.: gere em https://1password.com/password-generator)
   - (as que começam com `NEXT_PUBLIC_` são públicas; as outras marque como secretas)
4. **Deploy**. A foto diária já fica agendada pelo arquivo `vercel.json` (todo dia às 23h de Brasília).
5. No Supabase → **Authentication → URL Configuration** → **Site URL** = o endereço da Vercel.

Pronto. Teste: entre com o administrador, abra **Usuários e acessos** e clique em **Registrar foto do dia agora** para criar o primeiro ponto do histórico.

---

## Dia a dia (para quem usa)

- **Preencher a planilha** como sempre, especialmente: `STATUS`, `ITEM DA MANUTENÇÃO` (no formato do GABARITO, ex. `HIDRAULICO - MANGUEIRAS`), `STATUS PROCESSO`, `DATA PROCESSO` e `PREVISÃO DE SAÍDA`.
- O painel mostra a mudança em até ~2 minutos.
- Pelo painel: clique num veículo → **Atualizar este veículo** → **Salvar na planilha** (Editores e Administrador).
- As setas ▲▼ e os gráficos de evolução começam a aparecer a partir do 2º dia de foto registrada.
