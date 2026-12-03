import { DatabaseSync } from 'node:sqlite';
import { avaliarPendencia } from './lib-aviso-inadimplencia-os010.mjs';
import { criarWorkerAvisos } from './worker-aviso-inadimplencia-os010.mjs';

/* Banco de QA, não um adaptador de produção. O corte só escreve a tabela
 * fictícia corte_qa, não atualiza validade, direito real de acesso ou RLS. */
export function abrirAvisoQa(uri, { agora, config, canal }) {
  if (!/^file:os010-qa-[a-z0-9-]+\?mode=memory&cache=shared$/.test(uri)) {
    throw Error('O ensaio aceita apenas SQLite em memória de QA.');
  }
  const db=new DatabaseSync(uri);
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS conta(
      clinica TEXT NOT NULL,cobranca TEXT NOT NULL,status TEXT NOT NULL,
      expira INTEGER NOT NULL,destino TEXT NOT NULL,verificada INTEGER NOT NULL,
      confirmado INTEGER NOT NULL CHECK(confirmado IN (0,1)),
      PRIMARY KEY(clinica,cobranca)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS aviso(
      chave TEXT PRIMARY KEY,clinica TEXT NOT NULL,cobranca TEXT NOT NULL,
      prazo_notificado INTEGER NOT NULL, estado TEXT NOT NULL
        CHECK(estado IN ('enfileirado','enviado','entregue','falhou','incerto')),
      remoto TEXT, destino TEXT, enviado_em INTEGER, entrega_em INTEGER,
      UNIQUE(clinica,cobranca), FOREIGN KEY(clinica,cobranca) REFERENCES conta(clinica,cobranca)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS corte_qa(
      clinica TEXT NOT NULL,cobranca TEXT NOT NULL,chave TEXT NOT NULL,
      aprovado_em INTEGER NOT NULL, entrega_em INTEGER NOT NULL,
      prazo INTEGER NOT NULL, PRIMARY KEY(clinica,cobranca),
      FOREIGN KEY(chave) REFERENCES aviso(chave),
      CHECK(entrega_em<prazo AND prazo<=aprovado_em)
    ) STRICT;
  `);
  const lerConta=db.prepare('SELECT * FROM conta WHERE clinica=? AND cobranca=?');
  const lerAviso=db.prepare('SELECT * FROM aviso WHERE chave=?');
  const lerCorte=db.prepare('SELECT * FROM corte_qa WHERE clinica=? AND cobranca=?');
  const gravarConta=db.prepare(`INSERT INTO conta VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(clinica,cobranca) DO UPDATE SET status=excluded.status,
    expira=excluded.expira,destino=excluded.destino,verificada=excluded.verificada,
    confirmado=excluded.confirmado WHERE excluded.verificada>conta.verificada OR (
    excluded.verificada=conta.verificada AND NOT (
      conta.status IN ('CONFIRMED','RECEIVED') AND excluded.status NOT IN ('CONFIRMED','RECEIVED')
    ))`);
  const inserirAviso=db.prepare(`INSERT INTO aviso(chave,clinica,cobranca,prazo_notificado,estado)
    VALUES(?,?,?,?,'enfileirado') ON CONFLICT DO NOTHING`);
  const gravarAviso=db.prepare(`UPDATE aviso SET estado=?,remoto=?,destino=?,enviado_em=?,entrega_em=?
     WHERE chave=? AND estado=?`);
  const gravarCorte=db.prepare('INSERT INTO corte_qa VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING');
  const limpaCorte=db.prepare('DELETE FROM corte_qa WHERE clinica=? AND cobranca=?');

  function txn(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const out=fn();db.exec('COMMIT');return out; }
    catch(e){db.exec('ROLLBACK');throw e;}
  }
  function chave(e) {return 'os010:aviso:'+e.clinica+':'+e.cobranca;}
  function titulo(e) {return lerConta.get(e.clinica,e.cobranca);}
  function dom(m) { return m && {
    chave:m.chave,estado:m.estado,remoto:m.remoto,destinoRef:m.destino,enviadoEm:m.enviado_em,entregaEm:m.entrega_em
  }; }
  function params(c) {return {
    conta:{clinica:c.clinica,cobranca:c.cobranca,status:c.status},
    agora:agora(),expira:c.expira,avisoAntecedenciaMs:config.avisoAntecedenciaMs,
    prazoAposEntregaMs:config.prazoAposEntregaMs,
  }; }
  function leituraRecente(c) {
    return Number.isSafeInteger(config.maxIdadeLeituraMs) && config.maxIdadeLeituraMs>0 &&
      c.verificada<=agora() && agora()-c.verificada<=config.maxIdadeLeituraMs;
  }
  const rodar=criarWorkerAvisos({
    agora,config,
    buscarConta:async e=>{const c=titulo(e);return c ? {
      conta:{clinica:c.clinica,cobranca:c.cobranca,status:c.status},expira:c.expira,
      destinoRef:c.destino,destinoVerificado:c.confirmado===1 && leituraRecente(c),
    } : null;},
    obterFila:async k=>dom(lerAviso.get(k)),
    reservar:async ({chave:k,escopo})=>txn(()=>{
      const c=titulo(escopo);
      return !!c && c.confirmado===1 && leituraRecente(c) &&
        avaliarPendencia(params(c)).acao==='enfileirar-aviso' &&
        inserirAviso.run(k,c.clinica,c.cobranca,c.expira).changes===1;
    }),
    marcar:async ({chave:k,de,para})=>txn(()=>{
      const a=lerAviso.get(k);
      if(!a || a.estado!==de || !({
        enfileirado:['enviado','incerto','falhou'],enviado:['entregue'],
      }[de]||[]).includes(para.estado))return false;
      return gravarAviso.run(para.estado,para.remoto??null,para.destinoRef??null,
        para.enviadoEm??null,para.entregaEm??null,k,de).changes===1;
    }),
    enviarAviso:async req=>{
      const c=titulo(req.escopo), a=lerAviso.get(req.chave);
      if (!c || c.confirmado!==1 || !leituraRecente(c) ||
          a?.estado!=='enfileirado' || c.expira!==a.prazo_notificado ||
          req.expira!==c.expira || req.destinoRef!==c.destino ||
          avaliarPendencia(params(c)).acao!=='enfileirar-aviso')return {aceito:false};
      return canal.enviar(req);
    },
    consultarRecibo:req=>canal.consultar(req),
  });
  function aplicarCorte(e){
    return txn(()=>{
      const c=titulo(e), a=lerAviso.get(chave(e));
      if(!c || !leituraRecente(c) || c.status!=='OVERDUE')return {bloqueou:false,motivo:'sem-atraso-confirmado'};
      if(!a || a.estado!=='entregue' || c.expira!==a.prazo_notificado ||
         c.destino!==a.destino || c.confirmado!==1 ||
         avaliarPendencia({...params(c),aviso:dom(a)}).acao!=='cumpre-requisitos-de-aviso'){
        return {bloqueou:false,motivo:'sem-aviso-entregue-no-prazo'};
      }
      const mudou=gravarCorte.run(c.clinica,c.cobranca,a.chave,agora(),a.entrega_em,c.expira).changes===1;
      return {bloqueou:true,novo:mudou};
    });
  }
  function sincronizarQa({clinica,cobranca,status,expira,destino,confirmado,verificada}){
    return txn(()=>{
      const anterior=titulo({clinica,cobranca});
      const out=gravarConta.run(clinica,cobranca,status,expira,destino,verificada,confirmado?1:0);
      // Pagamento, contestação do destino ou novo prazo retiram o marcador QA.
      // Nenhum dado clínico é apagado.
      if(out.changes && (status!=='OVERDUE' || !confirmado ||
          (anterior && (anterior.expira!==expira || anterior.destino!==destino))))
        limpaCorte.run(clinica,cobranca);
      return out.changes;
    });
  }
  return {rodar,aplicarCorte,sincronizarQa,
    prova:e=>dom(lerAviso.get(chave(e))),
    estaBloqueada:e=>!!lerCorte.get(e.clinica,e.cobranca), fechar:()=>db.close()};
}
