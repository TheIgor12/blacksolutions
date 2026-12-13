/* O cartão do paciente no agendamento.

   Depois de "Seguir com agendamento" o cartão continuava inteiro na tela, com
   as quatro opções ocupando espaço e empurrando dia, hora e procedimento para
   baixo. Agora ele encolhe para uma linha de confirmação com os dados da
   ficha, e tem como voltar atrás. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');

const corpo=nome=>{
 const i=html.indexOf('function '+nome+'(');
 assert.notEqual(i,-1,'falta '+nome);
 let n=0;
 for(let k=html.indexOf('{',i);k<html.length;k++){
  if(html[k]==='{')n++;else if(html[k]==='}'&&--n===0)return html.slice(i,k+1);
 }
 throw Error('não fechou: '+nome);
};

const PACIENTE={id:'p1',nome:'Geraldo Rekowsky',codigo:'214',celular:'47991682300',
 cpf:'00089762010',rua:'Rua Georg Niemann',numero:'385',cidade:'Jaraguá do Sul',
 /* A ficha tem endereço e não tem CEP. É justamente esse caso que fazia o bloco
    inteiro aparecer em branco e obrigava a redigitar o que já estava gravado. */
 endereco:'Rua Georg Niemann',bairro:'Amizade',uf:'SC',cep:'',nascimento:'1962-04-09',
 profissao:'Aposentado',empresa:''};

function bancada(){
 let pintou=0;
 const campos={};
 ['celular','cpf','nascimento','cep','endereco','numero','bairro','cidade','uf','profissao','empresa',
  'data','hora','procedimento','profissional'].forEach(k=>{campos[k]={value:'',focus(){},scrollIntoView(){},offsetParent:{}}});
 campos.numero.value='999';
 const formulario={querySelector:sel=>{const m=/\[name="([^"]+)"\]/.exec(sel);return m?campos[m[1]]||null:null}};
 const caixa={
  splitNome:v=>({nome:String(v||'').trim()}),
  acharPac:v=>String(v||'').toLowerCase().includes('geraldo')?PACIENTE:null,
  pac:id=>id===PACIENTE.id?PACIENTE:null,
  pode:()=>true,
  esc:x=>String(x==null?'':x),
  str:x=>String(x||'').trim(),
  avatarPac:()=>'<img>',
  resumoAnamnese:()=>'sem alerta',
  enderecoDe:p=>p.rua?p.rua+', '+p.numero+' · '+p.cidade:'',
  fmtCPF:x=>String(x),
  mfPintarGlobal:()=>{pintou++},
  /* Formulário de mentira, só com os campos que importam para este teste. */
  $:sel=>sel==='#mf'?formulario:null,
  toast:()=>{},
  firstName:n=>String(n).split(' ')[0],
  pacParecidos:()=>[],
  SEG:()=>({pessoa:'Paciente'}),
  podeTela:()=>true,
  brDate:x=>String(x||''),
  idade:()=>null,
  console
 };
 vm.createContext(caixa);
 /* AG_SEGUIU é declarado fora das funções, junto delas no index.html. */
 new vm.Script(['let AG_SEGUIU=\'\';',corpo('avisoPaciente'),corpo('trocarPacienteAgendamento'),
  corpo('bfPreencherDoPaciente'),corpo('seguirAgendamento'),
  'this.avisoPaciente=avisoPaciente;this.seguirAgendamento=seguirAgendamento;this.trocarPacienteAgendamento=trocarPacienteAgendamento;'
 ].join('\n'),{filename:'index.html:agendamento'}).runInContext(caixa);
 return {caixa,pintadas:()=>pintou,campos};
}

/* 1. Antes de confirmar, o cartão traz as quatro opções. */
{
 const {caixa}=bancada();
 const h=caixa.avisoPaciente('Geraldo Rekowsky');
 for(const b of ['Inserir foto','Anamnese','Abrir ficha','Seguir com agendamento'])
  assert.ok(h.includes(b),'faltou o botão '+b);
 assert.ok(h.includes('Já cadastrado'));
}

/* 2. Depois de confirmar, encolhe: nenhum dos quatro botões, e os dados ficam. */
{
 const {caixa,pintadas}=bancada();
 caixa.avisoPaciente('Geraldo Rekowsky');
 caixa.seguirAgendamento('p1');
 assert.equal(pintadas(),1,'confirmar tem que redesenhar o aviso na hora');
 const h=caixa.avisoPaciente('Geraldo Rekowsky');
 for(const b of ['Inserir foto','Anamnese','Abrir ficha','Seguir com agendamento'])
  assert.ok(!h.includes(b),'o botão '+b+' tinha que sumir depois de confirmar');
 assert.ok(h.includes('Agendando para'),'tem que dizer para quem está agendando');
 assert.ok(h.includes('Geraldo Rekowsky')&&h.includes('código 214'),'os dados da ficha ficam à vista');
 assert.ok(h.includes('Rua Georg Niemann'),'o endereço da ficha fica à vista');
 assert.ok(h.includes('Trocar'),'tem que dar para voltar atrás');
}

/* 2b. Confirmar traz para a tela o que a ficha já sabe, sem passar por cima
      do que a pessoa digitou. */
{
 const {caixa,campos}=bancada();
 caixa.avisoPaciente('Geraldo Rekowsky');
 caixa.seguirAgendamento('p1');
 assert.equal(campos.endereco.value,'Rua Georg Niemann','o endereço da ficha tinha que vir preenchido');
 assert.equal(campos.bairro.value,'Amizade');
 assert.equal(campos.cidade.value,'Jaraguá do Sul');
 assert.equal(campos.uf.value,'SC');
 assert.equal(campos.cpf.value,'00089762010');
 assert.equal(campos.nascimento.value,'1962-04-09');
 assert.equal(campos.profissao.value,'Aposentado');
 assert.equal(campos.numero.value,'999','o que já estava digitado não pode ser trocado');
 assert.equal(campos.cep.value,'','campo que a ficha não tem continua vazio, para ser preenchido na hora');
 assert.equal(campos.empresa.value,'');
}

/* 3. Trocar devolve o cartão inteiro. */
{
 const {caixa}=bancada();
 caixa.avisoPaciente('Geraldo Rekowsky');
 caixa.seguirAgendamento('p1');
 caixa.trocarPacienteAgendamento();
 const h=caixa.avisoPaciente('Geraldo Rekowsky');
 assert.ok(h.includes('Seguir com agendamento'),'Trocar tem que devolver as opções');
}

/* 4. Trocar o nome para outra pessoa limpa a confirmação sozinho:
      a confirmação é daquele paciente, não da janela. */
{
 const {caixa}=bancada();
 caixa.seguirAgendamento('p1');
 const vazio=caixa.avisoPaciente('Fulano Que Nao Existe');
 assert.ok(!/Agendando para/.test(vazio),'nome de outra pessoa não pode herdar a confirmação');
 const h=caixa.avisoPaciente('Geraldo Rekowsky');
 assert.ok(h.includes('Seguir com agendamento'),'e o cartão volta inteiro');
}

/* 5. Confirmar não grava nada: é só confirmação de tela. */
assert.ok(!/save\(\)|S\.agendamentos/.test(corpo('seguirAgendamento')),
 'seguir com agendamento não pode gravar nada sozinho');

console.log('Cartão do agendamento: encolhe ao confirmar, mantém os dados da ficha e dá para voltar atrás.');
