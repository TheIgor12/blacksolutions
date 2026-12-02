create role anon;
create role authenticated;
create role service_role;
create schema extensions;
create table public.clinicas(id uuid primary key,nome text not null);
create table public.agenda_online(clinica_id uuid primary key,slug text unique not null,config jsonb not null,ativo boolean not null);
create table public.registros(clinica_id uuid not null,colecao text not null,id text not null,dados jsonb not null,excluido boolean not null,primary key(clinica_id,colecao,id));
create table public.agenda_online_pedidos(clinica_id uuid not null,telefone text not null,criado_em timestamptz default now());
create function public.clinica_liberada(p_clinica uuid) returns boolean language sql stable as $$ select exists (select 1 from public.clinicas where id=p_clinica) $$;
