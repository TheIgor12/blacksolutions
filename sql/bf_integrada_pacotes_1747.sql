-- BlackFlow 1.74.7: pacote vendido por uma colega, na Clínica Integrada.
-- Desde a 1.74.5 o pacote segue a regra do prontuário e não chega ao aparelho
-- da colega. Sem saber do pacote, o sistema cobrava a sessão de novo.
-- Estas duas funções resolvem sem abrir o prontuário nem o valor pago:
--   1. bf_integrada_pacotes: serviço, quem vendeu e quantas sessões faltam;
--   2. bf_integrada_pacote_sessao: conta ou devolve uma sessão. Repetir o mesmo
--      pedido não conta duas vezes.
-- Vale SOMENTE para clínicas do segmento Clínica Integrada. Nenhuma tabela,
-- regra de acesso ou função existente muda.
-- Voltar atrás:
--   drop function public.bf_integrada_pacotes(uuid);
--   drop function public.bf_integrada_pacote_sessao(uuid,text,text,boolean);
--   drop function bf_guard.pacote_aberto(jsonb);
--   drop function bf_guard.pacote_numero(text);

create or replace function bf_guard.pacote_numero(t text)
 returns integer language sql immutable parallel safe set search_path to ''
as $function$
 select case when btrim(t) ~ '^[0-9]{1,4}(\.0+)?$' then btrim(t)::numeric::integer else 0 end
$function$;

-- A mesma conta do aplicativo: pacote aprovado, com sessão sobrando.
create or replace function bf_guard.pacote_aberto(d jsonb)
 returns boolean language sql immutable parallel safe set search_path to ''
as $function$
 select (greatest(1,coalesce(bf_guard.pacote_numero(d->>'sessoesTotal'),0))>1 or coalesce(d->'pacote'='true'::jsonb,false))
  and coalesce(bf_guard.pacote_numero(d->>'sessoesRealizadas'),0)<greatest(1,coalesce(bf_guard.pacote_numero(d->>'sessoesTotal'),0))
  and bf_guard.nome_norm(d->>'statusOrig') !~ '(conclu|finaliz|executad|reprov|recus|cancel|perdid|follow|aberto|pendente|aguard|negocia)'
$function$;

create or replace function public.bf_integrada_pacotes(p_clinica uuid)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare e jsonb; r jsonb;
begin
 if (select auth.uid()) is null or p_clinica not in (select public.minhas_clinicas()) or not public.clinica_liberada(p_clinica)
  or not bf_guard.e_integrada(p_clinica) then raise exception 'Acesso não autorizado.' using errcode='42501'; end if;
 e:=bf_guard.integrada_escopo_clinico()->p_clinica::text;
 -- Quem administra e quem cuida da casa já recebe os pacotes.
 if e is null or not coalesce((e->>'perfil')::boolean,false) or not coalesce((e->>'propria')::boolean,false) then return '{}'::jsonb; end if;
 select coalesce(jsonb_object_agg(t.pid,t.l),'{}'::jsonb) into r from (
  select x.dados->>'pacienteId' pid, jsonb_agg(jsonb_build_object('id',x.id,'procedimento',coalesce(x.dados->>'procedimento',''),
    'profissional',coalesce(nullif(btrim(x.dados->>'profissional'),''),x.dados->>'bfAutor',''),
    'data',coalesce(x.dados->>'data',''),'validade',coalesce(x.dados->>'validade',''),
    'sessoesTotal',greatest(1,bf_guard.pacote_numero(x.dados->>'sessoesTotal')),
    'sessoesRealizadas',coalesce(bf_guard.pacote_numero(x.dados->>'sessoesRealizadas'),0)) order by x.dados->>'data', x.id) l
  from public.registros x
  where x.clinica_id=p_clinica and x.colecao='tratamentos' and not x.excluido and coalesce(x.dados->>'pacienteId','')<>''
   and bf_guard.pacote_aberto(x.dados) and not bf_guard.integrada_ve_clinico(e,x.dados)
  group by 1) t;
 return r;
end $function$;

create or replace function public.bf_integrada_pacote_sessao(p_clinica uuid, p_pacote text, p_agendamento text, p_desfazer boolean default false)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare e jsonb; d jsonb; ag jsonb; usos jsonb; uso jsonb; feitas integer; total integer; eu text:=(select auth.uid())::text;
begin
 if eu is null or p_clinica not in (select public.minhas_clinicas()) or not public.clinica_liberada(p_clinica)
  or not bf_guard.e_integrada(p_clinica)
  or coalesce(length(p_pacote),0) not between 1 and 80 or coalesce(length(p_agendamento),0) not between 1 and 80
  then raise exception 'Acesso não autorizado.' using errcode='42501'; end if;
 e:=bf_guard.integrada_escopo_clinico()->p_clinica::text;
 if e is null or not coalesce((e->>'perfil')::boolean,false) or not coalesce((e->>'propria')::boolean,false) or coalesce(e->>'nome','')=''
  then raise exception 'Acesso não autorizado.' using errcode='42501'; end if;

 -- Uma de cada vez: duas profissionais nunca gastam a mesma sessão.
 select dados into d from public.registros
  where clinica_id=p_clinica and colecao='tratamentos' and id=p_pacote and not excluido for update;
 if not found then
  if p_desfazer then return jsonb_build_object('feitas',0,'total',0); end if;
  raise exception 'Este pacote não existe mais.' using errcode='P0001';
 end if;
 usos:=case when jsonb_typeof(d->'bfSessoes')='array' then d->'bfSessoes' else '[]'::jsonb end;
 feitas:=coalesce(bf_guard.pacote_numero(d->>'sessoesRealizadas'),0);
 total:=greatest(1,coalesce(bf_guard.pacote_numero(d->>'sessoesTotal'),0));
 select x into uso from jsonb_array_elements(usos) x where x->>'ag'=p_agendamento limit 1;

 if p_desfazer then
  -- Só devolve a sessão quem contou.
  if uso is null or uso->>'por' is distinct from eu then return jsonb_build_object('feitas',feitas,'total',total); end if;
  feitas:=greatest(0,feitas-1);
  update public.registros set dados=d||jsonb_build_object('sessoesRealizadas',feitas,
    'statusOrig',case when bf_guard.nome_norm(d->>'statusOrig') ~ 'conclu' then coalesce(uso->>'antes','Aprovado') else coalesce(d->>'statusOrig','') end,
    'bfSessoes',(select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements(usos) x where x->>'ag' is distinct from p_agendamento))
   where clinica_id=p_clinica and colecao='tratamentos' and id=p_pacote;
  return jsonb_build_object('feitas',feitas,'total',total);
 end if;

 -- O mesmo atendimento já foi contado: devolve o que já estava.
 if uso is not null then return jsonb_build_object('n',(uso->>'n')::integer,'feitas',feitas,'total',total,'procedimento',d->>'procedimento'); end if;
 select dados into ag from public.registros where clinica_id=p_clinica and colecao='agendamentos' and id=p_agendamento and not excluido;
 -- Sem o atendimento na nuvem não dá para conferir a cliente: o aparelho envia e repete.
 if not found then raise exception 'Este atendimento ainda não chegou à nuvem.' using errcode='P0002'; end if;
 if (ag->>'pacienteId' is distinct from d->>'pacienteId' or not bf_guard.integrada_ve(e,'agendamentos',ag))
  then raise exception 'Este atendimento não é desta cliente ou é de outra profissional.' using errcode='P0001'; end if;
 if not bf_guard.pacote_aberto(d) then raise exception 'Este pacote não tem mais sessões.' using errcode='P0001'; end if;
 feitas:=feitas+1;
 update public.registros set dados=d||jsonb_build_object('sessoesRealizadas',feitas,
   'statusOrig',case when feitas>=total then 'Concluído' else coalesce(d->>'statusOrig','') end,
   'bfSessoes',usos||jsonb_build_array(jsonb_build_object('ag',p_agendamento,'n',feitas,'por',eu,'quem',e->>'nome','em',to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'antes',coalesce(d->>'statusOrig',''))))
  where clinica_id=p_clinica and colecao='tratamentos' and id=p_pacote;
 return jsonb_build_object('n',feitas,'feitas',feitas,'total',total,'procedimento',d->>'procedimento');
end $function$;

revoke all on function bf_guard.pacote_numero(text), bf_guard.pacote_aberto(jsonb) from public,anon,authenticated;
revoke all on function public.bf_integrada_pacotes(uuid), public.bf_integrada_pacote_sessao(uuid,text,text,boolean) from public,anon;
grant execute on function public.bf_integrada_pacotes(uuid), public.bf_integrada_pacote_sessao(uuid,text,text,boolean) to authenticated,service_role;
