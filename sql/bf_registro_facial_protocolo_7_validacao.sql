-- Validador aditivo. Não lê tabelas, não concede acesso clínico.
create or replace function bf_rf.protocolo_das_medicoes(flags integer, medidas jsonb)
returns integer language plpgsql immutable security invoker set search_path='' as $$
declare
 modo_sete boolean;
 j integer;
 m jsonb;
begin
 if flags is null or flags<0 or flags>2047 or jsonb_typeof(medidas) is distinct from 'array' then return null;end if;
 if jsonb_array_length(medidas)<>11 then return null;end if;
 modo_sete:=medidas->0='null'::jsonb;
 if modo_sete and (flags & ~1660)<>0 then return null;end if;
 for j in 0..10 loop
  m:=medidas->j;
  if modo_sete and j in (0,1,7,8) then
   if m is distinct from 'null'::jsonb then return null;end if;
  elsif modo_sete and j=9 then
   if m is distinct from '[null,null,null]'::jsonb then return null;end if;
  else
   if jsonb_typeof(m) is distinct from 'array' then return null;end if;
   if jsonb_array_length(m)<>3 then return null;end if;
   if exists(select 1 from jsonb_array_elements(m) x(v)
    where case when jsonb_typeof(v)<>'number' or v::text !~ '^-?[0-9]{1,4}$' then true
          else (v::text)::integer not between -1800 and 1800 end) then return null;end if;
  end if;
 end loop;
 return case when modo_sete then 5 else 4 end;
end $$;
revoke all on function bf_rf.protocolo_das_medicoes(integer,jsonb) from public,anon,authenticated;
grant execute on function bf_rf.protocolo_das_medicoes(integer,jsonb) to service_role;
