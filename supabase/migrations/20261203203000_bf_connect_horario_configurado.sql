-- Alinha o rótulo disponível do Connect com a configuração semanal da agenda.
-- Não consulta vagas: agenda configurada pode estar lotada em todos os dias exibidos.

CREATE OR REPLACE FUNCTION public.bf_connect_diretorio()
 RETURNS TABLE(nome text, cidade text, uf text, endereco text, segmento text, agenda text, disponivel boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(nullif(a.config->>'titulo',''), c.nome), p.municipio, p.uf,
         coalesce(nullif(a.config->>'endereco',''), p.endereco),
         coalesce(nullif(c.segmento,''), p.segmento), a.slug,
         coalesce(jsonb_typeof(a.config->'servicos') = 'array' and a.config->'servicos' <> '[]'::jsonb
           and case when jsonb_typeof(a.config->'horarios') = 'object' then
             exists (select 1 from jsonb_each(a.config->'horarios') as semana(dia, periodos)
                     where jsonb_typeof(semana.periodos) = 'array' and semana.periodos <> '[]'::jsonb)
           else false end, false)
  from public.bf_connect_perfis p
  join public.clinicas c on c.id = p.clinica_id
  join public.agenda_online a on a.clinica_id = p.clinica_id
  where a.ativo and a.slug ~ '^[a-z0-9][a-z0-9-]{1,39}[a-z0-9]$'
    and public.clinica_liberada(c.id)
  order by c.nome, a.slug;
$function$;

comment on function public.bf_connect_diretorio() is
  'Diretório comercial; disponivel indica serviços e algum período semanal configurado, não garante vaga. A agenda oficial decide a disponibilidade em tempo real.';
