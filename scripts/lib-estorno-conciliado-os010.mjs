/**
 * Candidato OS010: orquestra a devolução do valor integral de um pagamento.
 * Sem adaptadores de produção: nenhuma chamada de rede neste módulo.
 * A ordem de cancelamento, a verificação de elegibilidade e o operador
 * autorizado são estabelecidos fora daqui. Nunca deduz a política do prazo.
 */
const ident=(x,p)=>typeof x==='string' && x.startsWith(p) && x.length>p.length && /^[A-Za-z0-9_-]{4,96}$/.test(x);
const cents = x => typeof x === 'number' && Number.isFinite(x) &&
  Number.isSafeInteger(Math.round(x * 100)) && Math.abs(x * 100 - Math.round(x * 100)) < 1e-6
  ? Math.round(x * 100) : null;
const confirmado=(p)=>((p.billingType==='CREDIT_CARD' && ['CONFIRMED','RECEIVED'].includes(p.status)) ||
  (p.billingType==='PIX' && p.status==='RECEIVED'));
function confere(v,p) {
  return !!p && p.id===v.cobranca && p.customer===v.cliente &&
    p.subscription===v.assinatura && p.externalReference===v.clinica && cents(p.value)===v.centavos;
}
function estado(p,esperado) {
  const itens=Array.isArray(p.refunds)?p.refunds:[];
  // Ledger autoritativo. O status global e uma resposta HTTP 2xx não provam estorno.
  const certos=itens.filter(x=>x?.status==='DONE');
  if(certos.some(x=>cents(x.value)===null || cents(x.value)<=0))return 'revisao-manual';
  const pago=certos.reduce((s,x)=>s+cents(x.value),0);
  if(pago===esperado && p.status==='REFUNDED')return 'devolvido';
  if(pago>0 || itens.some(x=>x?.status==='DONE'))return 'revisao-manual';
  if(itens.length || ['REFUNDED','REFUND_REQUESTED','REFUND_IN_PROGRESS'].includes(p.status))return 'conciliar';
  return 'sem-estorno';
}
const status = estado => ({estado});
export function prepararEstornoConciliado({ autorizar, vinculoCancelado, consultar, reservarUmaVez, solicitar, registrar }) {
  async function contexto(comando) {
    // Os adaptadores devem autenticar a sessão, exigir aprovação explícita e
    // vincular a autorização ao operador, clínica, cobrança e valor exatos.
    const a=await autorizar(comando);
    if(a?.elegivel!==true || a.operadorValido!==true ||
       typeof comando.clinica!=='string' || a.clinica!==comando.clinica ||
       !ident(comando.cobranca,'pay_') || a.cobranca!==comando.cobranca ||
       !Number.isSafeInteger(a.centavos) || a.centavos<=0)return null;
    const v=await vinculoCancelado({clinica:a.clinica,cobranca:a.cobranca});
    if(v?.cancelada!==true || v.clinica!==a.clinica || v.cobranca!==a.cobranca ||
       v.centavos!==a.centavos || !ident(v.assinatura,'sub_') || !ident(v.cliente,'cus_'))return null;
    return Object.freeze({clinica:v.clinica,cobranca:v.cobranca,assinatura:v.assinatura,cliente:v.cliente,centavos:v.centavos});
  }
  async function ler(v){const p=await consultar(v.cobranca);return confere(v,p)?p:null;}
  return async function executar(comando) {
    try {
      const v = await contexto(comando);
      if(!v)return status('negado');
      const inicial=await ler(v);
      if(!inicial)return status('negado');
      const antes=estado(inicial,v.centavos);
      if(antes!=='sem-estorno'||!confirmado(inicial))return status(antes==='sem-estorno'?'nao-confirmado':antes);
      // A reserva deve ser atômica e persistente, unique por cobrança no ambiente do prestador.
      // Timeout ou 5xx nunca liberam a reserva. O próximo passo é conciliar, não reenviar.
      if(await reservarUmaVez(v)!==true)return status('conciliar');
      const atual=await contexto(comando);
      if(!atual || Object.keys(v).some(k=>atual[k]!==v[k]))return status('revisao-manual');
      const canonical=await ler(v);
      if(!canonical || !confirmado(canonical) || estado(canonical,v.centavos)!=='sem-estorno')return status('conciliar');
      try {
        await solicitar({ cobranca:v.cobranca, centavos:v.centavos });
        const resultado=await ler(v);
        const observacao=resultado ? estado(resultado,v.centavos) : 'conciliar';
        const classificado=observacao==='sem-estorno'?'conciliar':observacao;
        if(await registrar({ clinica:v.clinica,cobranca:v.cobranca,estado:classificado })!==true)return status('conciliar');
        return status(classificado);
      } catch { return status('conciliar'); }
    } catch { return status('conciliar'); }
  };
}
