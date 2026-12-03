import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';

const hash=x=>createHash('sha256').update(x).digest('hex');
const log=(n,t,result)=>console.log('OS010 CICLO QA',n,new Date(t).toISOString(),result);
const day=86400000,H=3600000;
const tokenAdmin='Bearer token-fixture-admin-da-clinica';
const tokenEquipe='Bearer token-fixture-equipe-da-clinica';
const uidAdmin='33333333-3333-4333-8333-333333333333';
const uidEquipe='44444444-4444-4444-8444-444444444444';
const sidAdmin='55555555-5555-4555-8555-555555555555';
const sidEquipe='66666666-6666-4666-8666-666666666666';
function entradasZip(bytes) {
  const entries=new Map();
  for(let p=0;p+30<=bytes.length && bytes.readUInt32LE(p)===0x04034b50;) {
    assert.equal(bytes.readUInt16LE(p+8),0);
    const size=bytes.readUInt32LE(p+18), n=bytes.readUInt16LE(p+26), e=bytes.readUInt16LE(p+28);
    const name=bytes.subarray(p+30,p+30+n).toString('utf8');
    p+=30+n+e;
    assert.equal(entries.has(name),false);
    entries.set(name,bytes.subarray(p,p+size));p+=size;
  }
  return entries;
}

/* Usa função SQL real do piloto, fila SQLite e exportador ZIP de QA
   nos limites de uma única clínica fictícia. Provedores externos simulados. */
export async function comporCiclo({ PGlite,sql,abrirAvisoQa,abrirVigenciaFinanceiraQa,
  criarExportacaoIntegral,dispararCartao,clinic,outra }) {
  const db=new PGlite();
  let a,v;
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
      CREATE TABLE public.clinicas(id uuid PRIMARY KEY,segmento text NOT NULL,plano text,ativa boolean,valido_ate date);
      CREATE TABLE public.bs_assinaturas(clinica_id uuid PRIMARY KEY,asaas_cliente text,asaas_assinatura text,asaas_cobranca text,plano text,forma text,valor numeric(10,2),status text,cancelado_em timestamptz,proximo_vencimento date,atualizado_em timestamptz);
      CREATE TABLE public.bs_assinatura_eventos(clinica_id uuid,evento text,cobranca text,valor numeric(10,2),bruto jsonb,liberou boolean);
      GRANT SELECT,UPDATE ON public.clinicas,public.bs_assinaturas TO service_role;
      GRANT INSERT,SELECT ON public.bs_assinatura_eventos TO service_role;
    `);
    for(const f of sql)await db.exec(f);
    const hoje=(await db.query(`select (now() at time zone 'America/Sao_Paulo')::date::text as hoje`)).rows[0].hoje;
    await db.query("insert into clinicas values($1,'podologia','teste',true,$2)",[clinic,hoje]);
    let primeiro=false;
    const pagamento=await dispararCartao({hoje,confirmar:async (x,assin)=>{
      assert.equal(x.p_clinica,clinic);
      if(!primeiro){
        await db.query(`insert into bs_assinaturas
          (clinica_id,asaas_cliente,asaas_assinatura,asaas_cobranca,plano,forma,valor,status,os010_piloto_cartao)
          values ($1,$2,$3,$4,$5,$6,$7,$8,true)`,
        [assin.clinica_id,assin.asaas_cliente,assin.asaas_assinatura,assin.asaas_cobranca,assin.plano,assin.forma,assin.valor,assin.status]);
        await db.exec('set role service_role');primeiro=true;
      }
      return (await db.query('select public.bs_os010_confirmar_cartao($1,$2,$3,$4,$5,$6) as r',
        [x.p_clinica,x.p_assinatura,x.p_cliente,x.p_cobranca,x.p_valor,x.p_vencimento])).rows[0].r;
    }});
    assert.equal(pagamento.forma,'cartao');assert.equal(pagamento.cobrancas,1);
    const state=(await db.query(`select c.plano,c.ativa,c.valido_ate::text as validade,s.status,
      (select count(*)::integer from bs_assinatura_eventos where liberou) as ciclos
      from clinicas c join bs_assinaturas s on c.id=s.clinica_id where c.id=$1`,[clinic])).rows[0];
    assert.equal(state.plano,'agenda');assert.equal(state.status,'PAGA');assert.equal(state.ciclos,1);assert.equal(state.ativa,true);
    log('01-05',Date.now(),'Cartão simulado: uma criação, webhook repetido, um ciclo no PostgreSQL de QA.');
    const base=state.validade,V=Date.parse(base+'T00:00:00.000Z')+day;
    // Antecedência, prazo mínimo e horizonte são parâmetros de teste, não condições comerciais.
    const prazoHoras=Number(process.env.BF_OS010_PRAZO_QA_HORAS??'24');
    const horizonteDias=Number(process.env.BF_OS010_REVISAO_QA_DIAS??'1');
    assert(Number.isSafeInteger(prazoHoras)&&prazoHoras>=1&&prazoHoras<=168);
    assert(Number.isSafeInteger(horizonteDias)&&horizonteDias>=1&&horizonteDias<=14);
    const prazoFixture=prazoHoras*H, antecedenciaFixture=2*prazoFixture;
    const revisao=new Date(V+horizonteDias*day).toISOString().slice(0,10);
    const destinoFixture='destino-isolado-'+(process.env.BF_OS010_CANAL_QA??'simulado');
    assert.match(destinoFixture,/^destino-isolado-[a-z0-9-]{1,40}$/);
    const config={avisoAntecedenciaMs:antecedenciaFixture,prazoAposEntregaMs:prazoFixture,
      maxIdadeLeituraMs:H,defereAteRevisao:true,maxRevisaoAprovada:revisao};
    const e={clinica:clinic,cobranca:'pay_segundo_ciclo_qa'};
    const uri='file:os010-qa-'+randomUUID()+'?mode=memory&cache=shared';
    let time=V-antecedenciaFixture,prova=null,envios=0;
    a=abrirAvisoQa(uri,{agora:()=>time,config,canal:{
      enviar:async()=>{envios++;return {aceito:true,remoto:'msg-canal-qa'};},
      consultar:async()=>prova,
    }});
    v=abrirVigenciaFinanceiraQa(uri,{agora:()=>time,config});
    v.eventoManualQa({id:clinic,plano:state.plano,ativa:state.ativa,valido_ate:base});
    const sync=status=>a.sincronizarQa({...e,status,expira:V,destino:destinoFixture,confirmado:true,verificada:time});
    const atualizar=()=>v.atualiza({...e,revisaoAprovada:revisao});
    const anexo=Buffer.from('ANEXO SEM DADO REAL');
    const registros=[{clinica_id:clinic,id:'ficha-sintetica',excluido:false,dados:{nome:'Paciente Fictício'}}];
    const original=structuredClone(registros);
    const ticket=new Map(),trilha=[], downloads=new Set();
    const acesso=async q=>{
      if(q.clinica!==clinic || ![uidAdmin,uidEquipe].includes(q.usuario))return null;
      return {...q,papel:q.usuario===uidAdmin?'admin':'recepcao',
        estado:a.estaBloqueada(e)&&!v.liberada(clinic)?'bloqueada_por_inadimplencia':'ativa'};
    };
    const app=criarExportacaoIntegral({
      catalogo:['pacientes'],clock:()=>time,verificarSessao:async t=>t===tokenAdmin?{id:uidAdmin,sessao:sidAdmin}:t===tokenEquipe?{id:uidEquipe,sessao:sidEquipe}:null,
      consultarAcesso:acesso,
      lerSnapshot:async()=>({clinica:clinic,consistente:true,corte:new Date(time).toISOString(),totalArquivos:1,
        conjuntos:[{nome:'pacientes',total:registros.length,completo:true,linhas:registros}],
        arquivos:[{clinica_id:clinic,ref:'anexo-ficticio',bytes:anexo.length,sha256:hash(anexo),exportavel:true}]}),
      lerArquivo:async()=>anexo,
      reservarPrivado:async row=>{ticket.set(row.codigoHash,row);return true;},
      consumirComTrilha:async q=>{
        const r=ticket.get(q.codigoHash);
        if(!r || downloads.has(q.codigoHash) || r.expira<=q.agora || r.usuario!==q.usuario || r.sessao!==q.sessao || r.clinica!==q.clinica)return null;
        downloads.add(q.codigoHash);
        if(!await q.revalidar())return null;
        trilha.push({clinica:q.clinica,evento:q.evento});ticket.delete(q.codigoHash);
        return {...r,auditada:true};
      },
    });
    const pedir=(acao,codigo,token=tokenAdmin,id=clinic)=>app(new Request('http://fixture.invalid/exportar',{
      method:'POST',headers:{authorization:token},body:JSON.stringify({acao,clinica:id,codigo}),
    }));
    sync('PENDING');
    assert.equal(atualizar(),'validade-operacional-provisoria');
    assert.equal((await pedir('gerar')).status,403);
    await Promise.all([a.rodar(e),a.rodar(e)]);assert.equal(envios,1);
    // Canal aceita, mas sem recibo não pode bloquear mesmo quando avançar ao corte.
    time=V;sync('OVERDUE');assert.equal(a.aplicarCorte(e).bloqueou,false);assert.equal(v.liberada(clinic),true);
    assert.equal((await pedir('gerar')).status,403);
    log('06',time,'Renovação sintética atrasada sem prova: manteve acesso e não liberou exportação pós-bloqueio.');
    // Recibo chegou tardiamente ao conciliador, mas o provedor comprova entrega
    // no instante válido. Um destinatário divergente não serve.
    const recebido=a.prova(e);
    prova={...recebido,destinoRef:'outro-destino',entregue:true,entregaEm:V-prazoFixture};
    await a.rodar(e);assert.equal(a.aplicarCorte(e).bloqueou,false);
    prova={...recebido,entregue:true,entregaEm:V-prazoFixture};
    await a.rodar(e);
    assert.equal(a.prova(e).estado,'entregue');
    assert.equal(a.aplicarCorte(e).novo,true);
    assert.equal(atualizar(),'vencimento-contratual-restaurado');assert.equal(v.liberada(clinic),false);
    assert.equal(v.estado(clinic).ativa,true);assert.deepEqual(registros,original);
    log('07-08',time,'Aviso e prazo verificados: corte financeiro único, cadastro/ficha intactos.');
    assert.equal((await pedir('gerar',undefined,tokenAdmin,outra)).status,403);
    assert.equal((await pedir('gerar',undefined,tokenEquipe)).status,403);
    const gen=await pedir('gerar');assert.equal(gen.status,201,await gen.clone().text());assert.equal(gen.headers.get('location'),null);
    const {codigo}=await gen.json();
    const rs=await Promise.all([pedir('baixar',codigo),pedir('baixar',codigo)]);
    assert.deepEqual(rs.map(x=>x.status).sort(),[200,404]);assert.equal(trilha.length,1);
    const dl=rs.find(x=>x.ok);assert.match(dl.headers.get('cache-control'),/no-store/);
    const entries=entradasZip(Buffer.from(await dl.arrayBuffer()));
    const manifest=JSON.parse(entries.get('manifesto.json'));
    assert.equal(manifest.conjuntos.length,1);assert.equal(manifest.anexos.length,1);
    for(const f of [...manifest.conjuntos,...manifest.anexos]){
      const b=entries.get(f.arquivo);assert.equal(b.length,f.bytes);assert.equal(hash(b),f.sha256);
    }
    assert.equal(entries.get(manifest.anexos[0].arquivo).toString(),'ANEXO SEM DADO REAL');
    assert.deepEqual(registros,original);
    log('08-exporta',time,'ZIP privado consumido uma vez pelo administrador, arquivo e conjunto conferidos por SHA-256.');
  }finally{v?.fechar();a?.fechar();await db.close();}
}

/* Etapa 09 tem outra clínica e outra assinatura do prestador no ensaio. */
export async function comporCancelamento({clinicaCiclo,cancelar,prepararEstornoConciliado}) {
  const {DatabaseSync}=await import('node:sqlite');
  const {clinica,pago,deletions}=await cancelar();
  assert.notEqual(clinica,clinicaCiclo);
  assert.equal(deletions,1);assert.equal(pago.externalReference,clinica);
  // ID de cobrança independente para não reutilizar a fixture da etapa 06.
  const f={...pago,refunds:[]};
  assert.equal(f.id,'pay_cancelamento_qa');assert.equal(f.subscription,'sub_cancelamento_qa');
  const comando={clinica,cobranca:f.id};
  const centavos=Math.round(100*f.value);
  const db=new DatabaseSync(':memory:');
  db.exec('create table reservas (cobranca text primary key); create table eventos(cobranca text primary key,estado text);');
  try{
    let concluir,chegou;
    let chamadas=0;
    const aberta=new Promise(r=>{chegou=r});
    const aguarda=new Promise(r=>{concluir=r});
    const refund=prepararEstornoConciliado({
      autorizar:async x=>({operadorValido:x.clinica===clinica, elegivel:x.cobranca===f.id,clinica,cobranca:f.id,centavos}),
      vinculoCancelado:async()=>({clinica,cobranca:f.id,centavos,cancelada:deletions===1,assinatura:f.subscription,cliente:f.customer}),
      consultar:async()=>structuredClone(f),
      reservarUmaVez:async x=>db.prepare('insert or ignore into reservas values(?)').run(x.cobranca).changes===1,
      solicitar:async x=>{
        chamadas++;assert.deepEqual(x,{cobranca:f.id,centavos});
        f.status='REFUND_IN_PROGRESS';
        chegou();await aguarda;
      },
      registrar:async x=>db.prepare('insert or ignore into eventos values(?,?)').run(x.cobranca,x.estado).changes===1,
    });
    assert.equal((await refund({clinica:clinicaCiclo,cobranca:f.id})).estado,'negado');
    const primeira=refund(comando);
    await Promise.race([aberta,primeira.then(()=>assert.fail('Estorno de teste não chegou ao prestador.'))]);
    assert.equal((await refund(comando)).estado,'conciliar');
    f.status='REFUNDED'; // o status plano não prova que o valor foi devolvido
    assert.equal((await refund(comando)).estado,'conciliar');
    assert.equal(chamadas,1);
    f.refunds=[{status:'DONE',value:f.value}];concluir();
    assert.equal((await primeira).estado,'devolvido');
    assert.equal((await refund(comando)).estado,'devolvido');
    assert.equal(chamadas,1);
    assert.deepEqual({...db.prepare('select * from eventos').get()},{cobranca:f.id,estado:'devolvido'});
    log('09',Date.now(),'Outra clínica sintética: cancelamento pelo handler; estorno simulado, uma solicitação e prova integral conciliada.');
  }finally{db.close();}
}
