-- BlackFlow 1.73.0: envio de WhatsApp pela API oficial da Meta, com o numero e a conta da propria clinica.
-- A clinica paga as mensagens direto a Meta. A BlackSolutions nao cobra nem intermedeia esse valor.
-- (Ja aplicada no projeto blszdbjpxgtloblxlusr; guardada aqui para recriar o banco.)

create table if not exists public.bf_whats_config(
 clinica_id uuid primary key references public.clinicas(id) on delete cascade,
 ativo boolean not null default false,
 modo text not null default 'manual' check (modo in ('manual','automatico')),
 horas_antes int not null default 24 check (horas_antes between 1 and 72),
 janela_inicio time not null default '08:00',
 janela_fim time not null default '20:00',
 atualizado_em timestamptz not null default now(),
 atualizado_por uuid
);

-- Conexao com a conta WhatsApp Business da clinica. O token fica so aqui,
-- sem nenhuma regra de leitura para o aplicativo: apenas o servidor le.
create table if not exists public.bf_whats_conexao(
 clinica_id uuid primary key references public.clinicas(id) on delete cascade,
 estado_oauth text,
 estado_criado timestamptz,
 waba_id text,
 phone_number_id text,
 numero_exibicao text,
 nome_verificado text,
 token text,
 modelo text,
 modelo_status text,
 status text not null default 'desconectado',
 conectado_em timestamptz,
 atualizado_em timestamptz not null default now()
);

create table if not exists public.bf_whats_envios(
 id uuid primary key default gen_random_uuid(),
 clinica_id uuid not null references public.clinicas(id) on delete cascade,
 agendamento_id text not null,
 paciente_id text,
 data_atendimento text,
 tipo text not null default 'confirmacao',
 origem text not null default 'automatico',
 telefone_final text,
 status text not null default 'pendente',
 resposta text,
 erro text,
 meta_id text,
 custo_estimado numeric(10,4) not null default 0,
 criado_em timestamptz not null default now(),
 atualizado_em timestamptz not null default now(),
 unique(clinica_id, agendamento_id, data_atendimento, tipo)
);
alter table public.bf_whats_envios add column if not exists telefone_hash text;
create index if not exists bf_whats_envios_meta on public.bf_whats_envios(meta_id);
create index if not exists bf_whats_envios_clinica on public.bf_whats_envios(clinica_id, criado_em desc);

alter table public.bf_whats_config enable row level security;
alter table public.bf_whats_conexao enable row level security;
alter table public.bf_whats_envios enable row level security;
revoke all on public.bf_whats_conexao from anon, authenticated;
revoke insert, update, delete on public.bf_whats_envios from anon, authenticated;
revoke insert, update, delete on public.bf_whats_config from anon, authenticated;

drop policy if exists bf_whats_config_ler on public.bf_whats_config;
create policy bf_whats_config_ler on public.bf_whats_config for select to authenticated
 using (exists(select 1 from public.membros m where m.clinica_id=bf_whats_config.clinica_id and m.user_id=auth.uid()));
drop policy if exists bf_whats_envios_ler on public.bf_whats_envios;
create policy bf_whats_envios_ler on public.bf_whats_envios for select to authenticated
 using (exists(select 1 from public.membros m where m.clinica_id=bf_whats_envios.clinica_id and m.user_id=auth.uid()));

-- Segredo do despachante: gerado aqui, guardado no cofre, nunca sai do banco.
do $$ begin
 if not exists(select 1 from vault.secrets where name='bf_whats_cron_secret') then
  perform vault.create_secret(encode(gen_random_bytes(32),'hex'),'bf_whats_cron_secret','Despachante do WhatsApp automatico');
 end if;
end $$;

create or replace function public.bf_whats_cron_ok(p text) returns boolean
language sql security definer set search_path='' as $$
 select coalesce(length(p)>=32 and p=(select decrypted_secret from vault.decrypted_secrets where name='bf_whats_cron_secret'),false)
$$;
revoke all on function public.bf_whats_cron_ok(text) from public, anon, authenticated;
grant execute on function public.bf_whats_cron_ok(text) to service_role;

create or replace function public.bf_whats_despachar() returns bigint
language plpgsql security definer set search_path='' as $$
declare s text; u text;
begin
 if not exists(select 1 from public.bf_whats_config c join public.bf_whats_conexao x using(clinica_id)
   where c.ativo and c.modo='automatico' and x.status='conectado') then return 0; end if;
 select decrypted_secret into s from vault.decrypted_secrets where name='bf_whats_cron_secret';
 u:='https://blszdbjpxgtloblxlusr.supabase.co/functions/v1/bf-whatsapp';
 return net.http_post(url:=u, body:=jsonb_build_object('acao','rodar'),
   headers:=jsonb_build_object('Content-Type','application/json','x-bf-cron',s), timeout_milliseconds:=55000);
end $$;
revoke all on function public.bf_whats_despachar() from public, anon, authenticated;

select cron.schedule('bf-whats-despachar','*/10 * * * *','select public.bf_whats_despachar()')
 where not exists(select 1 from cron.job where jobname='bf-whats-despachar');

-- Limite diario de perguntas a IA da Tati, por clinica, contado no banco (vale para todas as instancias).
create table if not exists public.bf_ia_uso(
 clinica_id uuid not null references public.clinicas(id) on delete cascade,
 dia date not null,
 n int not null default 0,
 primary key(clinica_id, dia)
);
alter table public.bf_ia_uso enable row level security;
revoke all on public.bf_ia_uso from anon, authenticated;
create or replace function public.bf_ia_consumir(p_clinica uuid, p_limite int) returns boolean
language plpgsql security definer set search_path='' as $$
declare v int;
begin
 insert into public.bf_ia_uso(clinica_id,dia,n) values(p_clinica,(now() at time zone 'America/Sao_Paulo')::date,1)
 on conflict(clinica_id,dia) do update set n=public.bf_ia_uso.n+1 where public.bf_ia_uso.n<p_limite
 returning n into v;
 return v is not null;
end $$;
revoke all on function public.bf_ia_consumir(uuid,int) from public, anon, authenticated;
grant execute on function public.bf_ia_consumir(uuid,int) to service_role;
