-- Habilitação clínica separada dos demais produtos. Fechada por padrão.
begin;
create table if not exists public.bf_cobranca_clinica_config (
  id smallint primary key default 1 check (id=1),
  checkout_cartao boolean not null default false,
  webhook_token_sha text check (webhook_token_sha is null or webhook_token_sha ~ '^[a-f0-9]{64}$'),
  atualizado_em timestamptz not null default now()
);
insert into public.bf_cobranca_clinica_config (id) values (1) on conflict do nothing;
alter table public.bf_cobranca_clinica_config enable row level security;
revoke all on public.bf_cobranca_clinica_config from public,anon,authenticated;
grant select on public.bf_cobranca_clinica_config to service_role;
commit;
