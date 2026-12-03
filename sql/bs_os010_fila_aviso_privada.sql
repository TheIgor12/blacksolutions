-- OS010: candidato de persistência interna do aviso, não executar em produção.
-- Não altera clínicas, vigência, cobranças, clinica_liberada ou policies.
BEGIN;
CREATE SCHEMA bf_os010_aviso_privado;
REVOKE ALL ON SCHEMA bf_os010_aviso_privado FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA bf_os010_aviso_privado TO service_role;

CREATE TABLE bf_os010_aviso_privado.fila (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinica uuid NOT NULL REFERENCES public.clinicas(id),
  assinatura text NOT NULL CHECK(assinatura ~ '^sub_[A-Za-z0-9_-]{5,96}$'),
  cobranca text NOT NULL CHECK(cobranca ~ '^pay_[A-Za-z0-9_-]{5,96}$'),
  canal text NOT NULL CHECK(canal ~ '^[a-z][a-z0-9_-]{1,31}$'),
  destino_sha text NOT NULL CHECK(destino_sha ~ '^[0-9a-f]{64}$'),
  avisar_de timestamptz NOT NULL,
  receber_ate timestamptz NOT NULL,
  estado text NOT NULL DEFAULT 'fila' CHECK(estado IN ('fila','reclamado','incerto','enviado','entregue')),
  criado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  token uuid, tentativa_em timestamptz, lease_ate timestamptz,
  remoto_sha text CHECK(remoto_sha ~ '^[0-9a-f]{64}$'),
  recibo_sha text CHECK(recibo_sha ~ '^[0-9a-f]{64}$'),
  entrega_em timestamptz,
  CHECK(avisar_de<receber_ate),
  CHECK(estado<>'reclamado' OR (token IS NOT NULL AND lease_ate IS NOT NULL AND tentativa_em IS NOT NULL)),
  CHECK((estado='entregue') = (recibo_sha IS NOT NULL AND entrega_em IS NOT NULL)),
  UNIQUE(clinica,cobranca),
  UNIQUE(canal,remoto_sha),
  UNIQUE(canal,recibo_sha)
);
CREATE INDEX fila_aviso_pendente ON bf_os010_aviso_privado.fila(avisar_de,id) WHERE estado='fila';
CREATE INDEX fila_aviso_lease ON bf_os010_aviso_privado.fila(lease_ate,id) WHERE estado='reclamado';
CREATE TABLE bf_os010_aviso_privado.evento (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  aviso uuid NOT NULL REFERENCES bf_os010_aviso_privado.fila(id),
  tipo text NOT NULL CHECK(tipo IN ('fila','reclamado','incerto','enviado','entregue')),
  ocorrido_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(aviso,tipo)
);
ALTER TABLE bf_os010_aviso_privado.fila ENABLE ROW LEVEL SECURITY;
ALTER TABLE bf_os010_aviso_privado.evento ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA bf_os010_aviso_privado FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA bf_os010_aviso_privado FROM PUBLIC, anon, authenticated, service_role;

-- O servidor autenticado ainda deve verificar a cobrança canônica no
-- provedor; este vínculo impede enfileirar assinatura alheia ou cancelada.
CREATE FUNCTION bf_os010_aviso_privado.enfileirar(
  p_clinica uuid,p_assinatura text,p_cobranca text,p_canal text,p_destino_sha text,
  p_avisar_de timestamptz,p_receber_ate timestamptz
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,bf_os010_aviso_privado,pg_temp AS $$
DECLARE n uuid;
BEGIN
  IF p_clinica IS NULL OR p_assinatura IS NULL OR p_assinatura !~ '^sub_[A-Za-z0-9_-]{5,96}$'
     OR p_cobranca IS NULL OR p_cobranca !~ '^pay_[A-Za-z0-9_-]{5,96}$'
     OR p_canal IS NULL OR p_canal !~ '^[a-z][a-z0-9_-]{1,31}$'
     OR p_destino_sha IS NULL OR p_destino_sha !~ '^[0-9a-f]{64}$'
     OR p_avisar_de IS NULL OR p_receber_ate IS NULL OR NOT isfinite(p_avisar_de)
     OR NOT isfinite(p_receber_ate) OR p_avisar_de>=p_receber_ate THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS(
    SELECT 1 FROM public.bs_assinaturas s JOIN public.clinicas c ON c.id=s.clinica_id
    WHERE s.clinica_id=p_clinica AND s.asaas_assinatura=p_assinatura
      AND s.cancelado_em IS NULL AND coalesce(s.status,'') NOT IN ('CANCELADA','DEVOLVIDA')
      AND c.ativa IS TRUE AND c.plano IS NOT NULL AND c.plano<>'teste'
  ) THEN RETURN NULL; END IF;
  INSERT INTO fila(clinica,assinatura,cobranca,canal,destino_sha,avisar_de,receber_ate)
    VALUES(p_clinica,p_assinatura,p_cobranca,p_canal,p_destino_sha,p_avisar_de,p_receber_ate)
    ON CONFLICT(clinica,cobranca) DO NOTHING RETURNING id INTO n;
  IF n IS NOT NULL THEN
    INSERT INTO evento(aviso,tipo) VALUES(n,'fila'); RETURN n;
  END IF;
  SELECT id INTO n FROM fila WHERE clinica=p_clinica AND cobranca=p_cobranca
    AND assinatura=p_assinatura AND canal=p_canal AND destino_sha=p_destino_sha
    AND avisar_de=p_avisar_de AND receber_ate=p_receber_ate;
  RETURN n;
END $$;

-- Cada claim é uma transação. O UUID do aviso é também a correlação estável
-- que o futuro adaptador deve enviar; o token é apenas a posse da tentativa.
CREATE FUNCTION bf_os010_aviso_privado.reivindicar(p_lease_seg integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,bf_os010_aviso_privado,pg_temp AS $$
DECLARE q fila%ROWTYPE; t timestamptz:=clock_timestamp();
BEGIN
  IF p_lease_seg IS NULL OR p_lease_seg NOT BETWEEN 15 AND 900 THEN RETURN NULL; END IF;
  SELECT f.* INTO q FROM fila f
    WHERE f.estado='fila' AND f.avisar_de<=t AND f.receber_ate>t
    AND EXISTS (
      SELECT 1 FROM public.bs_assinaturas s JOIN public.clinicas c ON c.id=s.clinica_id
      WHERE s.clinica_id=f.clinica AND s.asaas_assinatura=f.assinatura AND s.cancelado_em IS NULL
        AND coalesce(s.status,'') NOT IN ('CANCELADA','DEVOLVIDA') AND c.ativa IS TRUE AND c.plano<>'teste'
    )
    ORDER BY f.avisar_de,f.id LIMIT 1 FOR UPDATE OF f SKIP LOCKED;
  IF NOT FOUND THEN RETURN NULL; END IF;
  UPDATE fila SET estado='reclamado',token=gen_random_uuid(),tentativa_em=t,
    lease_ate=t+make_interval(secs=>p_lease_seg) WHERE id=q.id RETURNING * INTO q;
  INSERT INTO evento(aviso,tipo) VALUES(q.id,'reclamado');
  RETURN jsonb_build_object('id',q.id,'token',q.token,'clinica',q.clinica,'assinatura',q.assinatura,
    'cobranca',q.cobranca,'canal',q.canal,'destino_sha',q.destino_sha,
    'lease_ate',q.lease_ate,'receber_ate',q.receber_ate);
END $$;

CREATE FUNCTION bf_os010_aviso_privado.marcar_enviado(p_id uuid,p_token uuid,p_remoto_sha text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,bf_os010_aviso_privado,pg_temp AS $$
DECLARE n uuid;
BEGIN
  IF p_id IS NULL OR p_token IS NULL OR p_remoto_sha IS NULL OR p_remoto_sha !~ '^[0-9a-f]{64}$'
    THEN RETURN false; END IF;
  UPDATE fila SET estado='enviado',remoto_sha=p_remoto_sha
  WHERE id=p_id AND token=p_token AND estado='reclamado' AND lease_ate>=clock_timestamp()
  RETURNING id INTO n;
  IF n IS NOT NULL THEN INSERT INTO evento(aviso,tipo) VALUES(n,'enviado'); RETURN true; END IF;
  RETURN EXISTS(SELECT 1 FROM fila WHERE id=p_id AND token=p_token
                AND estado IN ('enviado','entregue') AND remoto_sha=p_remoto_sha);
EXCEPTION WHEN unique_violation THEN RETURN false;
END $$;

-- Timeout ou reinício não retornam ao início da fila: resultado incerto
-- exige consultar o prestador pelo mesmo UUID antes de qualquer nova ação.
CREATE FUNCTION bf_os010_aviso_privado.marcar_incertos(p_lote integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,bf_os010_aviso_privado,pg_temp AS $$
DECLARE n integer;
BEGIN
  IF p_lote IS NULL OR p_lote NOT BETWEEN 1 AND 100 THEN RETURN 0; END IF;
  WITH b AS (
    SELECT id FROM fila WHERE estado='reclamado' AND lease_ate<clock_timestamp()
    ORDER BY lease_ate,id LIMIT p_lote FOR UPDATE SKIP LOCKED
  ), mudou AS (
    UPDATE fila f SET estado='incerto' FROM b WHERE f.id=b.id RETURNING f.id
  )
  INSERT INTO evento(aviso,tipo) SELECT id,'incerto' FROM mudou;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n;
END $$;

-- Somente o adaptador privado, após consulta/autenticação do provedor,
-- grava o recibo. Corpo enviado por navegador nunca é prova. Hashes
-- preservam vínculo sem guardar endereço, mensagem ou segredo.
CREATE FUNCTION bf_os010_aviso_privado.registrar_recibo(
  p_id uuid,p_canal text,p_destino_sha text,p_remoto_sha text,p_recibo_sha text,p_entrega_em timestamptz
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,bf_os010_aviso_privado,pg_temp AS $$
DECLARE q fila%ROWTYPE;
BEGIN
  IF p_id IS NULL OR p_canal IS NULL OR p_destino_sha IS NULL OR p_destino_sha !~ '^[0-9a-f]{64}$'
    OR p_remoto_sha IS NULL OR p_remoto_sha !~ '^[0-9a-f]{64}$'
    OR p_recibo_sha IS NULL OR p_recibo_sha !~ '^[0-9a-f]{64}$'
    OR p_entrega_em IS NULL OR NOT isfinite(p_entrega_em) OR p_entrega_em>clock_timestamp()
    THEN RETURN false; END IF;
  SELECT * INTO q FROM fila WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR q.estado NOT IN ('incerto','enviado','entregue') OR q.canal<>p_canal OR q.destino_sha<>p_destino_sha
     OR (q.remoto_sha IS NOT NULL AND q.remoto_sha<>p_remoto_sha)
     OR q.tentativa_em IS NULL OR p_entrega_em<q.tentativa_em THEN RETURN false; END IF;
  IF q.estado='entregue' THEN RETURN q.recibo_sha=p_recibo_sha AND q.entrega_em=p_entrega_em; END IF;
  UPDATE fila SET estado='entregue',remoto_sha=p_remoto_sha,recibo_sha=p_recibo_sha,entrega_em=p_entrega_em WHERE id=q.id;
  INSERT INTO evento(aviso,tipo) VALUES(q.id,'entregue');
  RETURN true;
EXCEPTION WHEN unique_violation THEN RETURN false;
END $$;

CREATE FUNCTION bf_os010_aviso_privado.consultar(p_id uuid,p_clinica uuid,p_cobranca text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,bf_os010_aviso_privado,pg_temp AS $$
 SELECT jsonb_build_object('estado',f.estado,'entrega_em',f.entrega_em,'receber_ate',f.receber_ate,
   'prova_no_prazo',coalesce(f.estado='entregue' AND f.entrega_em<=f.receber_ate,false))
 FROM fila f WHERE f.id=p_id AND f.clinica=p_clinica AND f.cobranca=p_cobranca;
$$;

-- A reconciliação não recebe token de envio nem volta à fila. Após reinício
-- o adaptador consulta o prestador pelo UUID de correlação, não pelo hash.
CREATE FUNCTION bf_os010_aviso_privado.listar_conciliacao(
  p_lote integer,p_depois_em timestamptz DEFAULT NULL,p_depois_id uuid DEFAULT NULL
) RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,bf_os010_aviso_privado,pg_temp AS $$
 SELECT jsonb_build_object('id',f.id,'clinica',f.clinica,'assinatura',f.assinatura,
   'cobranca',f.cobranca,'canal',f.canal,'destino_sha',f.destino_sha,
   'estado',f.estado,'tentativa_em',f.tentativa_em)
 FROM fila f
 WHERE p_lote BETWEEN 1 AND 100 AND f.estado IN ('incerto','enviado')
   AND ((p_depois_em IS NULL AND p_depois_id IS NULL)
        OR (p_depois_em IS NOT NULL AND p_depois_id IS NOT NULL
            AND (f.tentativa_em,f.id)>(p_depois_em,p_depois_id)))
 ORDER BY f.tentativa_em,f.id LIMIT least(greatest(coalesce(p_lote,0),0),100);
$$;

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA bf_os010_aviso_privado FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA bf_os010_aviso_privado TO service_role;
COMMIT;
