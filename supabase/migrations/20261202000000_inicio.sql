-- Gestão de Frota · estrutura inicial
-- Rodar uma vez no Supabase: SQL Editor → colar tudo → Run.

-- 1) Quem pode entrar e com qual papel
create table if not exists public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  nome text,
  papel text not null default 'leitor' check (papel in ('admin', 'editor', 'leitor')),
  trocar_senha boolean not null default true,  -- obriga a criar senha própria no 1º acesso
  criado_em timestamptz not null default now()
);
alter table public.perfis enable row level security;
drop policy if exists "cada um le o proprio perfil" on public.perfis;
create policy "cada um le o proprio perfil" on public.perfis for select using (auth.uid() = id);

-- 2) Foto diária da frota (gera o histórico, as setas e os gráficos de evolução)
create table if not exists public.frota_diaria (
  dia date not null,
  placa text not null,
  status text not null,
  cliente text,
  grupo text,
  sistema text,
  status_processo text,
  valor numeric,
  data_processo date,
  previsao_saida date,
  registrado_em timestamptz not null default now(),
  primary key (dia, placa)
);
create index if not exists frota_diaria_dia on public.frota_diaria (dia);
alter table public.frota_diaria enable row level security; -- só o servidor lê/grava

-- 3) Registro de quem alterou o quê pelo sistema
create table if not exists public.alteracoes (
  id bigserial primary key,
  em timestamptz not null default now(),
  usuario_id uuid references auth.users (id) on delete set null,
  email text,
  placa text not null,
  campos jsonb not null
);
create index if not exists alteracoes_em on public.alteracoes (em desc);
alter table public.alteracoes enable row level security; -- só o servidor lê/grava
