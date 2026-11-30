-- Mantém o formato, metadados e acesso existentes; amplia dimensões sem reescrever anexos.
alter table public.bf_anexos_clinicos drop constraint if exists bf_foto_normalizada_formato;
alter table public.bf_anexos_clinicos add constraint bf_foto_normalizada_formato check (
 (foto_vista is null and foto_expressao is null and foto_original_sha256 is null and
  foto_normalizada_sha256 is null and foto_largura is null and foto_altura is null
  and split_part(storage_path,'/',3)<>'foto-clinica')
 or
 (foto_vista is not null and foto_vista in ('frontal','perfil_direito','perfil_esquerdo','obliqua_direita','obliqua_esquerda')
  and ((foto_vista='frontal' and foto_expressao is not null and foto_expressao in ('repouso','contracao'))
   or (foto_vista<>'frontal' and foto_expressao is null))
  and foto_original_sha256 is not null and foto_original_sha256 ~ '^[0-9a-f]{64}$'
  and foto_normalizada_sha256 is not null and foto_normalizada_sha256 ~ '^[0-9a-f]{64}$'
  and foto_largura is not null and foto_largura between 1 and 8192 and foto_altura is not null and foto_altura between 1 and 8192
  and foto_largura::bigint * foto_altura <= 24000000
  and tipo='fotografia' and mime_type='image/png'
  and storage_path=clinica_id::text || '/' || prontuario_id::text || '/foto-clinica/' || id::text || '.png')
) not valid;

