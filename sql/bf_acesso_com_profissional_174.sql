-- BlackFlow 1.74.0: o acesso de uma pessoa pode ser um texto (só o perfil) ou
-- um objeto (perfil e profissional ligada). Estas três funções só entendiam o
-- texto. Quem era ligada a uma profissional perdia o acesso clínico na nuvem:
-- o cadastro e a evolução ficavam presos no aparelho dela.
-- Só a leitura do perfil muda. Quem não tinha direito continua sem.
create or replace function bf_guard.perfil_clinico(c uuid)
 returns boolean language sql stable security definer set search_path to ''
as $function$
  select exists (
    select 1
    from public.membros m
    join auth.users a on a.id = m.user_id
    where m.user_id = (select auth.uid())
      and m.clinica_id = c
      and (
        m.papel = 'admin'
        or exists (
          select 1
          from public.registros cfg
          cross join lateral jsonb_array_elements(
            case when jsonb_typeof(cfg.dados->'perfis')='array' then cfg.dados->'perfis' else '[]'::jsonb end
          ) p(j)
          where cfg.clinica_id = c
            and cfg.colecao = 'config' and cfg.id = 'config' and not cfg.excluido
            and p.j->>'id' = case when jsonb_typeof(cfg.dados->'acessos'->lower(a.email))='object'
              then cfg.dados->'acessos'->lower(a.email)->>'perfil'
              else cfg.dados->'acessos'->>lower(a.email) end
            and p.j->'extras'->'clinico' = 'true'::jsonb
        )
      )
  );
$function$;

create or replace function bf_auditoria_interna.perfil_legacy_os007(c uuid, u uuid, clinico boolean)
 returns boolean language sql stable set search_path to ''
as $function$
 select exists(select 1 from public.membros m join auth.users a on a.id=m.user_id and a.deleted_at is null
 where m.clinica_id=c and m.user_id=u and (m.papel='admin' or (not clinico) or exists(
  select 1 from public.registros cfg
  cross join lateral jsonb_array_elements(case when jsonb_typeof(cfg.dados->'perfis')='array'
   then cfg.dados->'perfis' else '[]'::jsonb end) fp(j)
  where cfg.clinica_id=c and cfg.colecao='config' and cfg.id='config' and not cfg.excluido
   and fp.j->>'id'=case when jsonb_typeof(cfg.dados->'acessos'->lower(a.email))='object'
    then cfg.dados->'acessos'->lower(a.email)->>'perfil' else cfg.dados->'acessos'->>lower(a.email) end
   and fp.j->'extras'->'clinico'='true'::jsonb and coalesce(fp.j->'telas','[]'::jsonb)?'pacientes'
 )))
$function$;

create or replace function bf_rf.perfil_operador_clinico(clin uuid, operador uuid)
 returns boolean language sql stable security definer set search_path to ''
as $function$
 select exists(
  select 1 from auth.users au
  join public.registros cfg on cfg.clinica_id=clin and cfg.colecao='config' and cfg.id='config' and not cfg.excluido
  cross join lateral jsonb_array_elements(case when jsonb_typeof(cfg.dados->'perfis')='array' then cfg.dados->'perfis' else '[]'::jsonb end) fp(j)
  where au.id=operador and au.deleted_at is null
   and fp.j->>'id'=case when jsonb_typeof(cfg.dados->'acessos'->lower(au.email))='object'
    then cfg.dados->'acessos'->lower(au.email)->>'perfil' else cfg.dados->'acessos'->>lower(au.email) end
   and fp.j->'extras'->'clinico'='true'::jsonb
   and (coalesce(fp.j->'telas','[]'::jsonb) ? 'pacientes')
 )
$function$;
