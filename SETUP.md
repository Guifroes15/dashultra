# Gestão de Frota · Ultra: como colocar no ar

O painel funciona assim:

```
Planilha "FROTA ATUALIZADA"
 ├─ FROTA COMPLETA ............ cadastro de todos os veículos (modelo, proprietário, cliente, valor)
 ├─ FROTA PARÁ / MARANHÃO / AMAPÁ / CEMIG / OBRAS MENORES ... um filtro por contrato no painel
 └─ CONTROLE DIÁRIO ........... ★ a pessoa lança SÓ os veículos com problema (FORMA PRINCIPAL)
            ▲
            └── (opcional) Editor atualiza pelo painel → grava nesta mesma aba
        │
        ▼
Painel lê a planilha a cada ~1 min · veículo que NÃO está no controle = disponível
        │
        ▼
Toda noite (23h de Brasília) guarda uma "foto" da frota → histórico, setas ▲▼ e evolução
```

Sem nada configurado, o painel já roda **no seu computador** (`npm run dev`), lendo a planilha pelo link e **sem login**.
Para colocar na internet, faça os passos abaixo **nesta ordem**.

---

## Passo 0 · Preparar a planilha (5 minutos, uma vez só)

1. **Idioma Brasil:** Arquivo → Configurações → Localidade **Brasil** → Salvar. (Assim as datas ficam dia/mês/ano.)
2. **Criar a aba de controle:** clique no **+** (canto inferior esquerdo) → renomeie para exatamente `CONTROLE DIÁRIO`.
3. Na linha 1 dessa aba, cole este cabeçalho (copie a linha inteira; cada nome vai para uma coluna):

```
PLACA	STATUS	TIPO DE MANUTENÇÃO	KM ATUAL	ORIGEM	ITEM DA MANUTENÇÃO	SUB ITEM DA MANUTENÇÃO	RESPONSÁVEL EVO	STATUS PROCESSO	DATA PROCESSO	MAPA DA COTAÇÃO	VALOR GASTO	RESPONSABILIDADE DO CUSTO	FORNECEDOR	PREVISÃO DE SAÍDA	OBSERVAÇÃO
```

4. Pronto. A partir daí:
   - veículo **quebrou** → acrescente uma linha com a placa, `STATUS` = `INDISPONIVEL` (ou `SEM RETORNO`/`INATIVO`) e o resto que souber;
   - veículo **voltou a rodar** → mude o `STATUS` para `DISPONIVEL` ou apague a linha;
   - quem **não está** na aba conta como **disponível**.

> Enquanto a aba `CONTROLE DIÁRIO` não existir, o painel abre em **modo simulação** (status fictícios).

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
6. Na planilha **FROTA ATUALIZADA - nov26** → **Compartilhar** → cole o `client_email` → permissão **Editor** → Enviar.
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

- **Aba `CONTROLE DIÁRIO`:** uma linha por veículo com problema. Os campos mais importantes: `STATUS`, `ITEM DA MANUTENÇÃO` (formato `SISTEMA - ITEM`, ex. `HIDRAULICO - MANGUEIRAS`), `STATUS PROCESSO` (`EM COTAÇÃO`, `EM APROVAÇÃO`, `EM EXECUÇÃO`, `AGUARDANDO PAGAMENTO`), `DATA PROCESSO` e `PREVISÃO DE SAÍDA`.
- **Veículo novo ou que saiu da frota:** ajuste nas abas de cadastro (`FROTA COMPLETA` + aba do contrato). Na aba do contrato, escrever `DESMOBILIZADO` numa coluna livre deixa o veículo como inativo.
- O painel mostra a mudança em até ~2 minutos.
- Pelo painel: clique num veículo → **Atualizar este veículo** → **Salvar na planilha** (Editores e Administrador). Grava na aba `CONTROLE DIÁRIO`.
- As setas ▲▼ e os gráficos de evolução começam a aparecer a partir do 2º dia de foto registrada.
