-- Defesa em profundidade: configurações privadas requerem sessão existente.
-- Só remove EXECUTE de PUBLIC e anon em seis assinaturas exatas. Mantém grants
-- explícitos de authenticated/service_role e verificações internas de vínculo.
-- Não altera funções públicas de agenda, Connect, assinatura de documentos, cobrança ou webhook.
begin;
revoke execute on function
  public.bf_fiscal_token_apagar(uuid),
  public.bf_fiscal_token_gravar(uuid, text, text, text),
  public.bf_fiscal_token_situacao(uuid),
  public.bs_fiscal_apagar(),
  public.bs_fiscal_gravar(text, text, text),
  public.bs_fiscal_situacao()
from public, anon;

do $acl$
declare assinatura regprocedure;
begin
  foreach assinatura in array array[
    'public.bf_fiscal_token_apagar(uuid)'::regprocedure,
    'public.bf_fiscal_token_gravar(uuid,text,text,text)'::regprocedure,
    'public.bf_fiscal_token_situacao(uuid)'::regprocedure,
    'public.bs_fiscal_apagar()'::regprocedure,
    'public.bs_fiscal_gravar(text,text,text)'::regprocedure,
    'public.bs_fiscal_situacao()'::regprocedure
  ] loop
    if has_function_privilege('anon', assinatura, 'EXECUTE')
       or not has_function_privilege('authenticated', assinatura, 'EXECUTE')
       or not has_function_privilege('service_role', assinatura, 'EXECUTE') then
      raise exception 'ACL inesperada: %', assinatura;
    end if;
  end loop;
end
$acl$;
commit;
