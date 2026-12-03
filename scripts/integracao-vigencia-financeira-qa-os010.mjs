import { DatabaseSync } from 'node:sqlite';

/* Ponte de validade para QA descartável. Modela somente a projeção operacional;
   sem mudança no prazo contratual, na flag ativa ou em RLS/clinica_liberada. */
export function abrirVigenciaFinanceiraQa(uri,{agora,config}) {
  if(!/^file:os010-qa-[a-z0-9-]+\?mode=memory&cache=shared$/.test(uri))throw Error('Somente QA em memória.');
  const db=new DatabaseSync(uri);
  db.exec(`
    CREATE TABLE IF NOT EXISTS clinicas_qa(
      id TEXT PRIMARY KEY,plano TEXT NOT NULL,ativa INTEGER NOT NULL,
      valido_ate TEXT,cancelada INTEGER NOT NULL,
      CHECK(ativa IN (0,1) AND cancelada IN (0,1))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS vigencia_qa(
      clinica TEXT PRIMARY KEY,cobranca TEXT NOT NULL,plano TEXT NOT NULL,
      contratual TEXT NOT NULL,aplicada TEXT NOT NULL,
      CHECK(contratual<aplicada)
    ) STRICT;
  `);
  const clin=db.prepare('SELECT * FROM clinicas_qa WHERE id=?');
  const hold=db.prepare('SELECT * FROM vigencia_qa WHERE clinica=?');
  const conta=db.prepare('SELECT * FROM conta WHERE clinica=? AND cobranca=?');
  const corte=db.prepare('SELECT * FROM corte_qa WHERE clinica=? AND cobranca=?');
  const setData=db.prepare('UPDATE clinicas_qa SET valido_ate=? WHERE id=? AND ativa=1 AND cancelada=0 AND plano=? AND valido_ate=?');
  const salva=db.prepare(`INSERT INTO vigencia_qa VALUES (?,?,?,?,?)
    ON CONFLICT(clinica) DO UPDATE SET aplicada=excluded.aplicada
    WHERE vigencia_qa.cobranca=excluded.cobranca AND vigencia_qa.contratual=excluded.contratual`);
  const limpa=db.prepare('DELETE FROM vigencia_qa WHERE clinica=?');
  const insere=db.prepare(`INSERT INTO clinicas_qa VALUES(?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET plano=excluded.plano,ativa=excluded.ativa,
      valido_ate=excluded.valido_ate,cancelada=excluded.cancelada`);
  const hoje=()=>new Date(agora()).toISOString().slice(0,10);
  function data(x) {
    if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
    const t=Date.parse(x+'T00:00:00Z');
    return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===x;
  }
  const txn=f=>{db.exec('BEGIN IMMEDIATE');try{let r=f();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
  const segura=c=>c?.ativa===1 && c.cancelada===0 && c.plano!=='teste' && data(c.valido_ate);
  const recente=p=>p && Number.isSafeInteger(config.maxIdadeLeituraMs) && config.maxIdadeLeituraMs>0 &&
    p.verificada<=agora() && agora()-p.verificada<=config.maxIdadeLeituraMs;
  function atualiza({clinica,cobranca,revisaoAprovada}) {
    return txn(()=>{
      const c=clin.get(clinica),p=conta.get(clinica,cobranca),h=hold.get(clinica),k=corte.get(clinica,cobranca);
      if(!segura(c))return 'sem-acesso-financeiro-elegivel';
      if(!recente(p))return 'sem-cobranca-canonica-recente';
      if(h && (h.cobranca!==cobranca || h.plano!==c.plano || h.aplicada!==c.valido_ate))return 'revisao-de-vinculo-sem-escrita';
      const base=h?.contratual??c.valido_ate;
      if(['CANCELED','CANCELLED','CANCELADA','REFUNDED'].includes(p.status)){
        if(!h)return 'cancelamento-sem-protecao';
        if(setData.run(base,clinica,c.plano,h.aplicada).changes!==1)return 'conflito-sem-escrita';
        limpa.run(clinica);
        return 'protecao-removida-por-cancelamento';
      }
      const corteValido=k && p.status==='OVERDUE' && k.prazo===p.expira && k.prazo<=agora();
      if(corteValido && base<hoje()) {
        if(h) {
          if(setData.run(base,clinica,c.plano,h.aplicada).changes!==1)return 'conflito-sem-escrita';
          limpa.run(clinica);
        }
        return 'vencimento-contratual-restaurado';
      }
      if(!['PENDING','OVERDUE'].includes(p.status))return 'sem-mudanca-pagamento-ou-cancelamento';
      if(c.valido_ate<hoje())return 'ja-vencida-nao-reativar';
      if(config.defereAteRevisao!==true || !data(config.maxRevisaoAprovada) ||
         !data(revisaoAprovada) || revisaoAprovada>config.maxRevisaoAprovada ||
         revisaoAprovada<=c.valido_ate)return 'sem-limite-operacional-aprovado';
      if(setData.run(revisaoAprovada,clinica,c.plano,c.valido_ate).changes!==1)return 'conflito-sem-escrita';
      if(salva.run(clinica,cobranca,c.plano,base,revisaoAprovada).changes!==1)
        throw Error('A proteção sem trilha foi revertida.');
      return 'validade-operacional-provisoria';
    });
  }
  // Espelha o requisito do futuro trigger/escritor único: toda suspensão,
  // cancelamento ou renovação deve invalidar atomically a trilha operacional.
  function eventoManualQa({id,plano,ativa,valido_ate,cancelada=false}) {
    return txn(()=>{
      const h=hold.get(id);
      const d=h && valido_ate===h.aplicada ? h.contratual : valido_ate;
      insere.run(id,plano,ativa?1:0,d,cancelada?1:0);limpa.run(id);
    });
  }
  function liberada(id) {
    const c=clin.get(id);
    // Espelha o catálogo atual do Postgres: uma clínica inativa não tem acesso.
    return !!c && c.ativa===1 && (c.plano==='teste'
      ? data(c.valido_ate)&&c.valido_ate>=hoje()
      : c.valido_ate===null || (data(c.valido_ate)&&c.valido_ate>=hoje()));
  }
  return {atualiza,eventoManualQa,liberada,estado:id=>{
    const c=clin.get(id),h=hold.get(id);
    return c&&{ativa:c.ativa===1,cancelada:c.cancelada===1,valido_ate:c.valido_ate,contratual:h?.contratual??c.valido_ate};
  },fechar:()=>db.close()};
}
