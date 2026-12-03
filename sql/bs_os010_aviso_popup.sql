-- Candidato. Não altera acesso, vencimentos, cadastro, assinaturas ou RLS.
-- Canal interno separado: a abertura do pop-up nunca é recibo.
BEGIN;
CREATE SCHEMA bf_os010_popup_privado;
REVOKE ALL ON SCHEMA bf_os010_popup_privado FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE bf_os010_popup_privado.aviso (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinica uuid NOT NULL,
 assinatura text NOT NULL CHECK(assinatura ~ '^sub_[A-Za-z0-9_-]{1,120}$'),
 cobranca text NOT NULL CHECK(cobranca ~ '^pay_[A-Za-z0-9_-]{1,120}$'),
 dias smallint NOT NULL CHECK(dias BETWEEN 1 AND 90),
 exposto_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 lido_em timestamptz,
 lido_por uuid,
 sessao uuid,
 acao text CHECK(acao IN ('fechou','confirmou')),
 regularizar_ate timestamptz,
 UNIQUE(clinica,assinatura,cobranca),
 CHECK ((lido_em IS NULL AND lido_por IS NULL AND sessao IS NULL AND acao IS NULL AND regularizar_ate IS NULL)
        OR (lido_em IS NOT NULL AND lido_por IS NOT NULL AND sessao IS NOT NULL AND acao IS NOT NULL AND regularizar_ate IS NOT NULL))
);
REVOKE ALL ON ALL TABLES IN SCHEMA bf_os010_popup_privado FROM PUBLIC, anon, authenticated, service_role;

-- Exclusivo do reconciliador: só depois de validar a cobrança canônica no
-- provedor, gravar seu vínculo e obter o prazo aprovado. Não há valor padrão.
CREATE FUNCTION public.bs_os010_popup_preparar(p_clinica uuid,p_assinatura text,p_cobranca text,p_dias integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE out_id uuid;
BEGIN
 IF p_dias IS NULL OR p_dias NOT BETWEEN 1 AND 90 THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.bs_assinaturas s
   WHERE s.clinica_id=p_clinica AND s.asaas_assinatura=p_assinatura AND s.asaas_cobranca=p_cobranca
     AND s.status IN ('OVERDUE','EM_ATRASO') AND s.cancelado_em IS NULL)
 THEN RETURN NULL; END IF;
 INSERT INTO bf_os010_popup_privado.aviso(clinica,assinatura,cobranca,dias)
 VALUES(p_clinica,p_assinatura,p_cobranca,p_dias)
 ON CONFLICT(clinica,assinatura,cobranca) DO NOTHING RETURNING id INTO out_id;
 IF out_id IS NULL THEN
   SELECT a.id INTO out_id FROM bf_os010_popup_privado.aviso a WHERE
     (a.clinica,a.assinatura,a.cobranca,a.dias)=(p_clinica,p_assinatura,p_cobranca,p_dias);
 END IF;
 RETURN out_id;
END $$;
REVOKE ALL ON FUNCTION public.bs_os010_popup_preparar(uuid,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bs_os010_popup_preparar(uuid,text,text,integer) TO service_role;

-- Uma mesma fronteira atende leitura e confirmação. Nenhuma confirmação
-- é inferida da mera abertura, navegação, encerramento da aba ou localStorage.
-- Fechar o pop-up ou confirmar são ações independentes e auditáveis.
CREATE FUNCTION public.bs_os010_popup_meu(p_clinica uuid,p_confirmar uuid DEFAULT NULL,p_acao text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE membro uuid:=auth.uid(); sid uuid; s public.bs_assinaturas%ROWTYPE;
 a bf_os010_popup_privado.aviso%ROWTYPE; agora timestamptz;
BEGIN
 IF membro IS NULL OR p_clinica IS NULL OR
   coalesce(auth.jwt()->>'session_id','') !~ '^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$'
 THEN RETURN NULL; END IF;
 IF (p_confirmar IS NULL AND p_acao IS NOT NULL) OR
    (p_confirmar IS NOT NULL AND (p_acao IS NULL OR p_acao NOT IN ('fechou','confirmou')))
 THEN RETURN NULL; END IF;
 sid:=(auth.jwt()->>'session_id')::uuid;
 PERFORM 1 FROM auth.sessions t WHERE t.id=sid AND t.user_id=membro
    AND (t.not_after IS NULL OR t.not_after>clock_timestamp()) FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 PERFORM 1 FROM public.membros m WHERE m.clinica_id=p_clinica AND m.user_id=membro AND m.papel='admin' FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO s FROM public.bs_assinaturas b WHERE b.clinica_id=p_clinica FOR SHARE;
 IF NOT FOUND OR s.status IS NULL OR s.status NOT IN ('OVERDUE','EM_ATRASO') OR s.cancelado_em IS NOT NULL THEN RETURN NULL; END IF;
 SELECT * INTO a FROM bf_os010_popup_privado.aviso q
 WHERE q.clinica=p_clinica AND q.assinatura=s.asaas_assinatura AND q.cobranca=s.asaas_cobranca
 AND (p_confirmar IS NULL OR q.id=p_confirmar) FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF p_confirmar IS NOT NULL AND a.lido_em IS NULL THEN
   agora:=clock_timestamp();
   UPDATE bf_os010_popup_privado.aviso SET lido_em=agora,lido_por=membro,sessao=sid,acao=p_acao,
       regularizar_ate=agora+make_interval(hours=>a.dias*24)
   WHERE id=a.id RETURNING * INTO a;
 END IF;
 RETURN jsonb_build_object('id',a.id,'dias',a.dias,'lido_em',a.lido_em,'acao',a.acao,'regularizar_ate',a.regularizar_ate);
END $$;
REVOKE ALL ON FUNCTION public.bs_os010_popup_meu(uuid,uuid,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.bs_os010_popup_meu(uuid,uuid,text) TO authenticated;
COMMIT;
