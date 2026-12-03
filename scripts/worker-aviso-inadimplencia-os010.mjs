import { avaliarPendencia } from './lib-aviso-inadimplencia-os010.mjs';

/* Orquestração candidata OS010, sem exec do provedor ou trigger implantado.
 * Ao integrar: o adaptador deve se limitar ao Sandbox/QA; a fila deve ter UNIQUE
 * por chave e reservar/registrar com CAS; "aceito para envio" não é entrega.
 * Este worker nunca atualiza validade ou bloqueia clínica.
 */
export function criarWorkerAvisos({
  buscarConta, obterFila, reservar, marcar,
  enviarAviso, consultarRecibo, agora, config,
}) {
  const prazo={avisoAntecedenciaMs:config.avisoAntecedenciaMs,prazoAposEntregaMs:config.prazoAposEntregaMs};
  return async function rodar(escopo) {
    const data = await buscarConta(escopo);
    if (!data || data.conta?.clinica!==escopo.clinica || data.conta.cobranca!==escopo.cobranca) return {acao:'nenhuma'};
    const chave = 'os010:aviso:' + escopo.clinica + ':' + escopo.cobranca;
    const atual = await obterFila(chave);
    const init = {conta:data.conta,expira:data.expira,agora:agora(),...prazo};
    const conferir = aviso => avaliarPendencia({...init,aviso});
    if (conferir(null).acao==='nenhuma')return {acao:'nenhuma'};
    if (atual?.estado==='enviado' && atual.chave===chave && typeof atual.remoto==='string') {
      // O adaptador consulta com credencial exclusiva a prova canônica desse envio.
      const prova=await consultarRecibo({chave,remoto:atual.remoto});
      if (prova?.entregue===true && prova.chave===chave && prova.remoto===atual.remoto &&
          prova.destinoRef===atual.destinoRef && Number.isSafeInteger(prova.entregaEm) &&
          Number.isSafeInteger(atual.enviadoEm) && prova.entregaEm>=atual.enviadoEm &&
          prova.entregaEm<=agora()) {
        const entregue={...atual,estado:'entregue',entregaEm:prova.entregaEm};
        if(await marcar({chave,de:'enviado',para:entregue})===true)return conferir(entregue);
      }
      return conferir(atual);
    }
    if(atual?.chave===chave && atual.estado==='incerto')return {acao:'revisar-sem-corte',motivo:'resultado-do-envio-incerto',chave};
    const proximo=conferir(atual);
    if(proximo.acao!=='enfileirar-aviso')return proximo;
    const reserva=await reservar({chave,escopo});
    if(reserva!==true)return {acao:'aguardar-recibo',chave};
    try {
      const nova=await buscarConta(escopo);
      if(!nova || nova.conta?.clinica!==escopo.clinica || nova.conta.cobranca!==escopo.cobranca ||
          !nova.destinoVerificado || typeof nova.destinoRef!=='string' ||
          avaliarPendencia({conta:nova.conta,expira:nova.expira,agora:agora(),...prazo}).acao!=='enfileirar-aviso'){
        if(await marcar({chave,de:'enfileirado',para:{chave,estado:'falhou'}})!==true)
          return {acao:'revisar-sem-corte',motivo:'revalidacao-sem-trilha',chave};
        return {acao:'nenhuma'};
      }
      const enviadoEm=agora();
      const resposta=await enviarAviso({chave,escopo,expira:nova.expira,destinoRef:nova.destinoRef});
      if (resposta?.aceito!==true || typeof resposta.remoto!=='string' || !resposta.remoto) throw Error('resultado incerto');
      const para={chave,estado:'enviado',remoto:resposta.remoto,destinoRef:nova.destinoRef,enviadoEm};
      if(await marcar({chave,de:'enfileirado',para})!==true)throw Error('recebimento não persistido');
      return {acao:'aguardar-recibo',chave};
    } catch {
      try {await marcar({chave,de:'enfileirado',para:{chave,estado:'incerto'}});}catch{}
      return {acao:'revisar-sem-corte',motivo:'resultado-do-envio-incerto',chave};
    }
  };
}
