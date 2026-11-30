/* Troca de ramo pelo menu.
   O botao "Segmento: X . trocar" chamava perguntarSegmento, que desiste em
   silencio quando ja existe ramo gravado. Resultado: clique morto para todo
   mundo, inclusive para o acesso mestre. Este teste prende o comportamento
   novo e, ao mesmo tempo, prende a trava comercial: quem nao e mestre
   continua sem trocar de ramo por dentro do sistema. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');

/* 1. O botao do menu aponta para a funcao nova */
const botao=html.match(/onclick="UI\.drawer=false;[^"]*"[^>]*>Segmento:/);
assert.ok(botao,'botao de segmento sumiu do menu');
assert.ok(botao[0].includes('trocarSegmento()'),'o botao precisa chamar trocarSegmento');
assert.ok(!botao[0].includes('perguntarSegmento'),'o botao nao pode voltar a chamar perguntarSegmento');

/* 2. A entrada de primeiro acesso continua existindo e continua desistindo
      quando o ramo ja esta gravado: onboarding nao pode pedir ramo de novo */
const corpo=f=>{
 const i=html.indexOf('function '+f+'(');
 assert.notEqual(i,-1,'funcao ausente: '+f);
 let n=0,j=html.indexOf('{',i);
 for(let k=j;k<html.length;k++){
  if(html[k]==='{')n++;
  else if(html[k]==='}'&&--n===0)return html.slice(i,k+1);
 }
 throw Error('nao fechou: '+f);
};

const fontes=['perguntarSegmento','trocarSegmento','segmentoTravado','segmentoBloqueado','segCards']
 .map(corpo).join('\n');

function cenario({mestre,segmento,ativa=true,offline=false,auth=false}){
 const reg={modal:'',toasts:[]};
 const caixa={
  UI:{auth},
  NV:{mestre,segmento:segmento||'',ativa,offline,clinicaId:ativa?'c1':null,nomeClinica:'Clinica Teste'},
  S:{config:{segmento:segmento||'',clinica:'Clinica Teste'}},
  SEGMENTOS:{podologia:{nome:'Podologia',desc:'pes'},biomedicina:{nome:'Biomedicina',desc:'estetica avancada'},odontologia:{nome:'Odontologia',desc:'dentes'}},
  ASSINATURA:{contato:'https://exemplo.invalido'},
  SEG:()=>({nome:'Podologia'}),
  segK:()=>segmento||'',
  esc:x=>String(x==null?'':x),
  ico:()=>'',
  openModal:h=>{reg.modal=h},
  closeModal:()=>{reg.modal=''},
  toast:t=>{reg.toasts.push(t)},
  console
 };
 vm.createContext(caixa);
 new vm.Script(fontes,{filename:'index.html:segmento'}).runInContext(caixa);
 return {reg,caixa};
}

/* 3. Mestre com ramo gravado: o menu abre a escolha, com todos os ramos */
{
 const {reg,caixa}=cenario({mestre:true,segmento:'podologia'});
 caixa.trocarSegmento();
 assert.ok(reg.modal.includes('Acesso mestre'),'mestre deveria receber a escolha de ramo');
 for(const k of ['podologia','biomedicina','odontologia'])
  assert.ok(reg.modal.includes("escolherSegmento('"+k+"')"),'faltou o ramo '+k);
 assert.equal(reg.toasts.length,0);
}

/* 4. Cliente comum com ramo gravado: explicacao, nunca a escolha.
      Esta e a trava de preco. Se este bloco cair, qualquer clinica troca de
      ramo sozinha e sobe de plano sem pagar. */
{
 const {reg,caixa}=cenario({mestre:false,segmento:'podologia'});
 caixa.trocarSegmento();
 assert.ok(reg.modal.includes('O ramo do seu sistema não muda por aqui'),'cliente deveria ver a explicacao');
 assert.ok(!reg.modal.includes("escolherSegmento('biomedicina')"),'cliente nao pode receber a escolha de ramo');
}

/* 5. Sem nuvem: avisa, e nao abre nada */
{
 const {reg,caixa}=cenario({mestre:true,segmento:'podologia',offline:true});
 caixa.trocarSegmento();
 assert.equal(reg.modal,'','offline nao pode abrir janela');
 assert.equal(reg.toasts.length,1,'offline precisa avisar');
}

/* 6. Primeiro acesso, sem ramo nenhum: a pergunta de onboarding abre */
{
 const {reg,caixa}=cenario({mestre:false,segmento:''});
 caixa.perguntarSegmento();
 assert.ok(reg.modal.includes('Qual é o seu tipo de negócio?'),'primeiro acesso precisa perguntar o ramo');
}

/* 7. Onboarding nao pode perguntar de novo depois de gravado */
{
 const {reg,caixa}=cenario({mestre:false,segmento:'podologia'});
 caixa.perguntarSegmento();
 assert.equal(reg.modal,'','perguntarSegmento nao pode reabrir com ramo gravado');
}
{
 const {reg,caixa}=cenario({mestre:true,segmento:'podologia'});
 caixa.perguntarSegmento();
 assert.equal(reg.modal,'','nem para o mestre o onboarding reabre sozinho');
}

console.log('Troca de ramo: botão vivo para o mestre, explicação para o cliente, trava comercial e onboarding preservados.');
