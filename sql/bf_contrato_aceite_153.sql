-- ---------------------------------------------------------------------------
-- Aceite do contrato de licenca e do termo de tratamento de dados.
--
-- Guarda a prova do aceite, e nao so a marca de que houve aceite. O que faz
-- prova e o conjunto: a versao do texto, o resumo criptografico do texto que
-- foi mostrado, a data e a hora do servidor, quem aceitou, de que endereco de
-- rede e com qual navegador. Sem o resumo nao se consegue demonstrar depois
-- QUAL texto a pessoa leu, e e exatamente isso que se discute em juizo.
--
-- A data e a hora sao do servidor, nunca do aparelho da pessoa, porque relogio
-- de computador se ajusta.
--
-- Nada aqui e apagado nem alterado: um aceite e um fato, nao um estado.
-- ---------------------------------------------------------------------------

create table if not exists public.bs_contrato_aceite (
  id            bigint generated always as identity primary key,
  clinica_id    uuid        not null references public.clinicas(id) on delete cascade,
  user_id       uuid        not null,
  versao        text        not null,
  texto_hash    text        not null,
  nome          text,
  documento     text,
  email         text,
  ip            text,
  navegador     text,
  aceito_em     timestamptz not null default now()
);

comment on table  public.bs_contrato_aceite is 'Prova do aceite do contrato por clinica e por versao do texto.';
comment on column public.bs_contrato_aceite.texto_hash is 'SHA-256 do texto integral mostrado na tela, em minusculas.';
comment on column public.bs_contrato_aceite.aceito_em  is 'Hora do servidor. Nunca a do aparelho.';

create index if not exists bs_contrato_aceite_clinica on public.bs_contrato_aceite(clinica_id, versao);

alter table public.bs_contrato_aceite enable row level security;

-- Quem e da clinica le os aceites da propria clinica. Ninguem altera, ninguem
-- apaga: nao existe policy de update nem de delete, de proposito.
drop policy if exists bs_contrato_aceite_ler on public.bs_contrato_aceite;
create policy bs_contrato_aceite_ler on public.bs_contrato_aceite
  for select to authenticated
  using (clinica_id in (select minhas_clinicas()));

-- ---------------------------------------------------------------------------
-- Registro do aceite.
--
-- O endereco de rede e o navegador sao lidos dos cabecalhos da propria
-- requisicao, no servidor, e nao recebidos como parametro. Se viessem de
-- parametro, quem aceitasse poderia escrever o que quisesse ali, e a prova
-- nao valeria nada.
-- ---------------------------------------------------------------------------
create or replace function public.bf_contrato_aceitar(
  p_clinica   uuid,
  p_versao    text,
  p_hash      text,
  p_nome      text default null,
  p_documento text default null
) returns public.bs_contrato_aceite
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  cab   json;
  v_ip  text;
  v_ag  text;
  v_em  text;
  reg   public.bs_contrato_aceite;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para aceitar o contrato.';
  end if;

  if p_clinica is null or p_clinica not in (select minhas_clinicas()) then
    raise exception 'Esta conta não pertence ao estabelecimento informado.';
  end if;

  if coalesce(trim(p_versao),'') = '' or coalesce(trim(p_hash),'') = '' then
    raise exception 'Aceite sem versão ou sem resumo do texto não é aceite.';
  end if;

  -- 64 caracteres hexadecimais: e o formato de um SHA-256. Hash de outro
  -- tamanho significa que o texto nao foi resumido como se espera.
  if p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Resumo do texto em formato inválido.';
  end if;

  begin
    cab := current_setting('request.headers', true)::json;
  exception when others then
    cab := null;
  end;

  v_ip := coalesce(
            split_part(nullif(cab->>'x-forwarded-for',''), ',', 1),
            cab->>'cf-connecting-ip',
            cab->>'x-real-ip');
  v_ag := left(coalesce(cab->>'user-agent',''), 400);

  select email into v_em from auth.users where id = auth.uid();

  insert into public.bs_contrato_aceite
    (clinica_id, user_id, versao, texto_hash, nome, documento, email, ip, navegador)
  values
    (p_clinica, auth.uid(), trim(p_versao), lower(trim(p_hash)),
     nullif(trim(coalesce(p_nome,'')),''), nullif(trim(coalesce(p_documento,'')),''),
     v_em, nullif(trim(coalesce(v_ip,'')),''), nullif(v_ag,''))
  returning * into reg;

  return reg;
end $$;

revoke execute on function public.bf_contrato_aceitar(uuid,text,text,text,text) from public, anon;
grant   execute on function public.bf_contrato_aceitar(uuid,text,text,text,text) to authenticated;

comment on function public.bf_contrato_aceitar(uuid,text,text,text,text)
  is 'Registra o aceite do contrato. IP e navegador saem dos cabecalhos, no servidor.';
