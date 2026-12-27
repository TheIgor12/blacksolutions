/* BlackFlow 1.70.0: Saúde integrada da Biomedicina.
   O que é: a área de trabalho da biomédica, por paciente, com exames e valores
   de referência, peso e acompanhamento de GLP-1, bioimpedância,
   biorressonância, receitas de suplementos e de manipulados com modelos dela,
   aplicações com lote, dose, local e lado, baixa no estoque e gráficos.
   Nomes que usa: S.pacientes, S.produtos, S.movEstoque, S.profissionais e as
   coleções novas bioExames, bioMetricas, bioAvaliacoes, bioReceitas,
   bioModelos e bioAplicacoes (todas em defaultState, COLS e
   BF_COLECOES_CLINICAS). Tela: biosaude, em TELAS_CLINICAS.
   1.71.0, integração: a agenda abre o atendimento aqui ("Atender na
   Biomedicina") e a aplicação conclui o atendimento pelo mesmo caminho da
   agenda (setAgSt), que lança o valor no financeiro e conta a sessão do pacote.
   Os registros daqui entram na linha do tempo do prontuário (prontEventos) e a
   ficha ganha a aba "Saúde integrada". Peso e GLP-1 gravam em S.avaliacoes, a
   mesma coleção da aba Avaliação. O PDF do laudo fica anexado em Exames da
   ficha (docAdd). A aplicação mostra alertas da anamnese e a situação dos
   termos, guarda o atendimento e o termo ligados e lista também o que foi
   lançado em Produtos aplicados. O painel mostra a produção do mês e os
   retornos sem horário marcado. Todo registro guarda quem registrou.
   O que não faz: não diagnostica, não indica dose, produto, técnica nem local
   de aplicação e não prevê resultado. A faixa de referência é apoio de
   leitura: a impressa no laudo sempre prevalece, e resultado fora da faixa não
   é diagnóstico. Os modelos de receita são escritos pela profissional; o
   sistema não traz dose pronta. O laudo em PDF é lido neste aparelho, sem
   enviar o arquivo a ninguém. Biorressonância não equivale a exame
   laboratorial. */
(function(){
'use strict';
if(window.__bfBioSaude170)return;
window.__bfBioSaude170=true;
const TELA='biosaude';
const COL=['bioExames','bioMetricas','bioAvaliacoes','bioReceitas','bioModelos','bioAplicacoes'];
const E=x=>esc(String(x??''));
const $i=id=>document.getElementById('bfbs-'+id);
const val=id=>($i(id)?.value??'').trim();
const num=v=>{let s=String(v??'').trim().replace(/\s/g,'');if(!s)return null;
 if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
 const n=Number(s);return Number.isFinite(n)?n:null};
const fmt=(n,d=2)=>n==null||!Number.isFinite(+n)?'':(+n).toLocaleString('pt-BR',{maximumFractionDigits:d});
const hoje=()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,10)};
const dBr=x=>/^\d{4}-\d\d-\d\d/.test(String(x||''))?String(x).slice(0,10).split('-').reverse().join('/'):'';
const nid=()=>(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(36).slice(2));
const semAcento=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const garantir=()=>COL.forEach(c=>{if(!Array.isArray(S[c]))S[c]=[]});
const salvar=()=>{if(typeof save==='function')save()};

/* Biblioteca de referência para adultos. Faixas usuais dos laboratórios
   brasileiros e das diretrizes nacionais (SBPC/ML, SBC 2017, SBD 2023,
   bulas dos fabricantes de reagentes). Variam por método, laboratório, idade
   e sexo: a do laudo sempre prevalece. Sem faixa aqui = vale só a do laudo.
   Formato: [chave, nome, grupo, unidade, faixa, nomes no laudo]
   faixa: [min,max] ou {H:[min,max],M:[min,max]}; null = sem limite. */
const G={hem:'Hemograma',ren:'Rins e eletrólitos',hep:'Fígado e pâncreas',coa:'Coagulação',met:'Glicose e metabolismo',lip:'Colesterol e triglicerídeos',vit:'Vitaminas',min:'Ferro e minerais',tir:'Tireoide',hor:'Hormônios',inf:'Inflamação e outros',uri:'Urina'};
const CAT=[
 ['hemacias','Hemácias','hem','milhões/µL',{H:[4.5,5.9],M:[4.0,5.2]},'hemacias,eritrocitos,globulos vermelhos'],
 ['hemoglobina','Hemoglobina','hem','g/dL',{H:[13.5,17.5],M:[12.0,15.5]},'hemoglobina'],
 ['hematocrito','Hematócrito','hem','%',{H:[41,53],M:[36,46]},'hematocrito'],
 ['vcm','VCM','hem','fL',[80,100],'vcm,volume corpuscular medio'],
 ['hcm','HCM','hem','pg',[27,33],'hcm,hemoglobina corpuscular media'],
 ['chcm','CHCM','hem','g/dL',[32,36],'chcm,concentracao de hemoglobina corpuscular'],
 ['rdw','RDW','hem','%',[11.5,14.5],'rdw'],
 ['leucocitos','Leucócitos','hem','/µL',[4000,11000],'leucocitos,globulos brancos'],
 ['neutrofilos','Neutrófilos','hem','/µL',[1800,7700],'neutrofilos,segmentados'],
 ['linfocitos','Linfócitos','hem','/µL',[1000,4800],'linfocitos'],
 ['monocitos','Monócitos','hem','/µL',[200,1000],'monocitos'],
 ['eosinofilos','Eosinófilos','hem','/µL',[0,500],'eosinofilos'],
 ['basofilos','Basófilos','hem','/µL',[0,200],'basofilos'],
 ['plaquetas','Plaquetas','hem','/µL',[150000,450000],'plaquetas'],
 ['vpm','VPM','hem','fL',[7,11],'vpm,volume plaquetario medio'],
 ['reticulocitos','Reticulócitos','hem','%',[0.5,2.0],'reticulocitos'],
 ['vhs','VHS','inf','mm/h',{H:[0,15],M:[0,20]},'vhs,hemossedimentacao'],
 ['creatinina','Creatinina','ren','mg/dL',{H:[0.7,1.3],M:[0.6,1.1]},'creatinina'],
 ['ureia','Ureia','ren','mg/dL',[15,45],'ureia'],
 ['tfg','Filtração glomerular estimada','ren','mL/min/1,73m²',[90,null],'filtracao glomerular,tfg,egfr,ckd-epi'],
 ['acido_urico','Ácido úrico','ren','mg/dL',{H:[3.5,7.2],M:[2.6,6.0]},'acido urico'],
 ['sodio','Sódio','ren','mEq/L',[135,145],'sodio'],
 ['potassio','Potássio','ren','mEq/L',[3.5,5.1],'potassio'],
 ['cloro','Cloro','ren','mEq/L',[98,107],'cloro,cloreto'],
 ['calcio','Cálcio total','ren','mg/dL',[8.5,10.5],'calcio total,calcio'],
 ['calcio_ionico','Cálcio iônico','ren','mmol/L',[1.15,1.32],'calcio ionico,calcio ionizado'],
 ['fosforo','Fósforo','ren','mg/dL',[2.5,4.5],'fosforo'],
 ['magnesio','Magnésio','min','mg/dL',[1.6,2.6],'magnesio'],
 ['microalbumina','Microalbuminúria','uri','mg/g creatinina',[0,30],'microalbuminuria,albumina urinaria,relacao albumina'],
 ['tgo','TGO (AST)','hep','U/L',{H:[0,40],M:[0,32]},'tgo,ast,aspartato aminotransferase'],
 ['tgp','TGP (ALT)','hep','U/L',{H:[0,41],M:[0,33]},'tgp,alt,alanina aminotransferase'],
 ['ggt','Gama GT','hep','U/L',{H:[0,60],M:[0,40]},'gama gt,ggt,gama glutamil'],
 ['fosfatase','Fosfatase alcalina','hep','U/L',{H:[40,129],M:[35,104]},'fosfatase alcalina'],
 ['bilirrubina_t','Bilirrubina total','hep','mg/dL',[0.3,1.2],'bilirrubina total'],
 ['bilirrubina_d','Bilirrubina direta','hep','mg/dL',[0,0.3],'bilirrubina direta'],
 ['bilirrubina_i','Bilirrubina indireta','hep','mg/dL',[0.1,1.0],'bilirrubina indireta'],
 ['albumina','Albumina','hep','g/dL',[3.5,5.2],'albumina'],
 ['proteinas','Proteínas totais','hep','g/dL',[6.4,8.3],'proteinas totais'],
 ['ldh','LDH','hep','U/L',[135,225],'ldh,desidrogenase latica'],
 ['amilase','Amilase','hep','U/L',[28,100],'amilase'],
 ['lipase','Lipase','hep','U/L',[13,60],'lipase'],
 ['ck','CK (creatinoquinase)','inf','U/L',{H:[39,308],M:[26,192]},'cpk,creatinoquinase,creatina quinase,ck total'],
 ['inr','INR','coa','',[0.8,1.2],'inr,rni'],
 ['tp_atividade','Tempo de protrombina (atividade)','coa','%',[70,100],'atividade de protrombina,tempo de protrombina'],
 ['ttpa','TTPa','coa','segundos',[25,37],'ttpa,tempo de tromboplastina'],
 ['fibrinogenio','Fibrinogênio','coa','mg/dL',[200,400],'fibrinogenio'],
 ['ddimero','D-dímero','coa','ng/mL FEU',[0,500],'d-dimero,dimero d'],
 ['glicose','Glicose em jejum','met','mg/dL',[70,99],'glicose,glicemia'],
 ['hba1c','Hemoglobina glicada (HbA1c)','met','%',[null,5.6],'hemoglobina glicada,hba1c,a1c'],
 ['insulina','Insulina em jejum','met','µUI/mL',[2.6,24.9],'insulina'],
 ['homa','HOMA-IR','met','',[null,2.7],'homa-ir,homa ir,homa'],
 ['peptideo_c','Peptídeo C','met','ng/mL',[1.1,4.4],'peptideo c'],
 ['frutosamina','Frutosamina','met','µmol/L',[205,285],'frutosamina'],
 ['col_total','Colesterol total','lip','mg/dL',[null,189],'colesterol total'],
 ['hdl','HDL colesterol','lip','mg/dL',[40,null],'hdl'],
 ['ldl','LDL colesterol (baixo risco)','lip','mg/dL',[null,129],'ldl'],
 ['nao_hdl','Colesterol não HDL','lip','mg/dL',[null,159],'nao-hdl,nao hdl'],
 ['vldl','VLDL colesterol','lip','mg/dL',[null,30],'vldl'],
 ['triglicerideos','Triglicerídeos (jejum)','lip','mg/dL',[null,149],'triglicerideos,triglicerides,triglicerideo'],
 ['vit_d','Vitamina D (25-OH)','vit','ng/mL',[20,100],'25-hidroxivitamina d,25 oh vitamina d,vitamina d'],
 ['vit_b12','Vitamina B12','vit','pg/mL',[197,771],'vitamina b12,cobalamina'],
 ['folato','Ácido fólico','vit','ng/mL',[3.9,null],'acido folico,folato'],
 ['vit_a','Vitamina A (retinol)','vit','mg/L',[0.3,0.7],'vitamina a,retinol'],
 ['vit_e','Vitamina E','vit','mg/L',[5,20],'vitamina e,tocoferol'],
 ['vit_c','Vitamina C','vit','mg/dL',[0.4,2.0],'vitamina c,acido ascorbico'],
 ['vit_b6','Vitamina B6','vit','µg/L',[5,50],'vitamina b6,piridoxal'],
 ['vit_b1','Vitamina B1','vit','µg/L',[28,85],'vitamina b1,tiamina'],
 ['ferro','Ferro sérico','min','µg/dL',{H:[65,175],M:[50,170]},'ferro serico,ferro'],
 ['ferritina','Ferritina','min','ng/mL',{H:[30,400],M:[13,150]},'ferritina'],
 ['transferrina','Transferrina','min','mg/dL',[200,360],'transferrina'],
 ['sat_transferrina','Saturação da transferrina','min','%',[20,50],'saturacao da transferrina,indice de saturacao'],
 ['ctlf','Capacidade total de ligação do ferro','min','µg/dL',[250,450],'capacidade total de ligacao,ctlf,tibc'],
 ['zinco','Zinco','min','µg/dL',[70,120],'zinco'],
 ['cobre','Cobre','min','µg/dL',[70,140],'cobre'],
 ['selenio','Selênio','min','µg/L',[46,143],'selenio'],
 ['tsh','TSH','tir','µUI/mL',[0.4,4.5],'tsh,tireotrofina,hormonio tireoestimulante'],
 ['t4l','T4 livre','tir','ng/dL',[0.9,1.8],'t4 livre,tiroxina livre'],
 ['t3t','T3 total','tir','ng/dL',[80,200],'t3 total'],
 ['t3l','T3 livre','tir','pg/mL',[2.0,4.4],'t3 livre'],
 ['anti_tpo','Anti-TPO','tir','UI/mL',[null,34],'anti-tpo,antitireoperoxidase,anticorpo antiperoxidase'],
 ['anti_tg','Antitireoglobulina','tir','UI/mL',[null,115],'antitireoglobulina,anti-tg'],
 ['testosterona','Testosterona total','hor','ng/dL',{H:[249,836],M:[8.4,48.1]},'testosterona total'],
 ['testosterona_l','Testosterona livre','hor','ng/dL',null,'testosterona livre'],
 ['estradiol','Estradiol','hor','pg/mL',null,'estradiol'],
 ['progesterona','Progesterona','hor','ng/mL',null,'progesterona'],
 ['fsh','FSH','hor','mUI/mL',null,'fsh,hormonio foliculo estimulante'],
 ['lh','LH','hor','mUI/mL',null,'lh,hormonio luteinizante'],
 ['prolactina','Prolactina','hor','ng/mL',{H:[4.0,15.2],M:[4.8,23.3]},'prolactina'],
 ['cortisol','Cortisol (manhã)','hor','µg/dL',[6.2,19.4],'cortisol'],
 ['dhea_s','DHEA-S','hor','µg/dL',null,'dhea-s,sulfato de deidroepiandrosterona'],
 ['shbg','SHBG','hor','nmol/L',null,'shbg,globulina ligadora'],
 ['igf1','IGF-1','hor','ng/mL',null,'igf-1,somatomedina'],
 ['psa','PSA total','hor','ng/mL',[null,4.0],'psa total,antigeno prostatico'],
 ['beta_hcg','Beta-hCG','hor','mUI/mL',null,'beta hcg,beta-hcg,gonadotrofina'],
 ['pcr','PCR','inf','mg/L',[null,5],'proteina c reativa,pcr'],
 ['pcr_us','PCR ultrassensível','inf','mg/L',[null,1],'pcr ultrassensivel,pcr-us'],
 ['homocisteina','Homocisteína','inf','µmol/L',[5,15],'homocisteina'],
 ['acido_latico','Ácido lático','inf','mmol/L',[0.5,2.2],'acido latico,lactato'],
 ['ph_urina','pH urinário','uri','',[5.0,8.0],'ph'],
 ['densidade_urina','Densidade urinária','uri','',[1.005,1.030],'densidade']
];
const CATK=Object.fromEntries(CAT.map(c=>[c[0],c]));
const FONTE='Faixa usual para adultos (laboratórios brasileiros e diretrizes nacionais). A do laudo prevalece.';
function sexo(p){const s=semAcento(p?.sexo);return s.startsWith('f')?'M':s.startsWith('m')?'H':''}
function faixa(k,p){const c=CATK[k];if(!c||!c[4])return null;const f=c[4];
 if(Array.isArray(f))return {min:f[0],max:f[1]};
 const s=sexo(p);if(s)return {min:f[s][0],max:f[s][1]};
 return {min:Math.min(f.H[0],f.M[0]),max:Math.max(f.H[1],f.M[1]),semSexo:true}}
function refDe(r,p){
 const a=num(r.refMin),b=num(r.refMax);
 if(a!=null||b!=null)return {min:a,max:b,fonte:'laudo'};
 const f=faixa(r.k,p);return f?{...f,fonte:'biblioteca'}:null}
function classe(r,p){const v=num(r.valor);const f=refDe(r,p);if(v==null||!f)return null;
 if(f.min!=null&&v<f.min)return 'abaixo';if(f.max!=null&&v>f.max)return 'acima';return 'dentro'}
const ROT={dentro:['Dentro da referência','b-ok'],abaixo:['Abaixo da referência','b-warn'],acima:['Acima da referência','b-warn']};
const faixaTxt=f=>!f?'Use a referência do laudo':f.min!=null&&f.max!=null?fmt(f.min,3)+' a '+fmt(f.max,3):f.min!=null?'a partir de '+fmt(f.min,3):'até '+fmt(f.max,3);

/* Estado da tela */
const B={pid:'',aba:'geral',linhas:[],ind:'peso',periodo:180,rec:{tipo:'suplementos',itens:[]},msg:'',lendo:false,local:'deltoide',lado:'direito',busca:''};
const pacAtual=()=>S.pacientes.find(p=>String(p.id)===String(B.pid));
const doPac=c=>(S[c]||[]).filter(x=>String(x.pacienteId)===String(B.pid));
/* Grava com o mesmo tipo de id do cadastro: o prontuário e a ficha comparam com === */
const pidReal=()=>{const p=S.pacientes.find(x=>String(x.id)===String(B.pid));return p?p.id:B.pid};
function idade(p){const n=p?.nascimento;if(!/^\d{4}-\d\d-\d\d$/.test(n||''))return '';const a=new Date(n+'T12:00:00'),h=new Date();let i=h.getFullYear()-a.getFullYear();if(h<new Date(h.getFullYear(),a.getMonth(),a.getDate()))i--;return i>=0&&i<130?i+' anos':''}
function cabe(){return !UI.auth&&S.config.segmento==='biomedicina'&&!(typeof soAgenda==='function'&&soAgenda())&&podeTela(TELA)}
const quem=()=>{try{return typeof nomeUsuario==='function'?String(nomeUsuario()||''):''}catch(_){return ''}};
const dinheiro=v=>typeof money==='function'?money(v):'R$ '+fmt(v,2);
/* 1.71.0: uma fonte só para peso e medidas. Peso, cintura e GLP-1 entram em
   S.avaliacoes, a mesma coleção da aba Avaliação da ficha; os registros antigos
   de bioMetricas continuam sendo lidos, então nada se perde. */
function medidas(pid){const ok=x=>String(x.pacienteId)===String(pid);
 const a=(S.avaliacoes||[]).filter(ok).map(x=>({...x,peso:num(x.peso),cintura:num(x.cintura),altura:num(x.altura),col:'avaliacoes'}));
 const b=(S.bioMetricas||[]).filter(ok).map(x=>({...x,col:'bioMetricas'}));
 return [...a,...b].filter(x=>/^\d{4}-\d\d-\d\d/.test(String(x.data||'')))}
/* Atendimento aberto pela agenda: liga aplicação, financeiro e sessão do pacote */
const agAtual=()=>B.agId?(S.agendamentos||[]).find(a=>a.id===B.agId&&String(a.pacienteId)===String(B.pid)):null;
const atendido=a=>typeof stAg==='function'?stAg(a)==='Atendido':/atendid/i.test(a?.status||'');
function concluirAg(perguntar){const a=agAtual();if(!a||atendido(a)||typeof setAgSt!=='function')return;
 if(perguntar&&!confirm('Marcar o atendimento das '+(a.hora||'')+' como realizado? Como na agenda, o valor vai para o financeiro e a sessão do pacote é contada.'))return;
 B.agId='';setAgSt(a.id,'Atendido');
 /* Na biomedicina a cobrança sai pela comanda, como na agenda. Se o
    atendimento ficou sem cobrança, oferece abrir a comanda dele. */
 setTimeout(()=>{try{const root=document.getElementById('modalRoot');if(root&&root.innerHTML.trim())return;
  if(typeof pode==='function'&&!pode('valores'))return;if(typeof comandaDoAgendamento!=='function')return;
  const temLanc=typeof lancDoAg==='function'&&lancDoAg(a),temCom=typeof bfComandaAg==='function'&&bfComandaAg(a);
  if(!temLanc&&!temCom&&!a.sessaoPacote&&confirm('Este atendimento ainda não tem cobrança. Abrir a comanda agora?'))comandaDoAgendamento(a.id)}catch(_){}},250)}

/* Liberação do prontuário clínico sem número de conselho.
   Decisão do Igor em 17/12/2026: a biomédica e o dentista usam o mapa e o
   prontuário sem informar CRBM ou CRO. O cadastro do profissional,
   exigido pelo banco para ler e gravar o prontuário, é criado sozinho para o
   administrador da clínica. O número pode ser preenchido depois. */
let provisao='';
async function provisionar(){
 if(!NV.ativa||NV.offline||!NV.sb||!NV.clinicaId||!NV.sessao?.user?.id||NV.papel!=='admin')return;
 const seg=S.config.segmento;if(!['biomedicina','odontologia'].includes(seg))return;
 const chave=NV.clinicaId+'|'+NV.sessao.user.id+'|'+seg;if(provisao===chave)return;provisao=chave;
 try{
  const r=await NV.sb.from('bf_profissionais').select('id,ativo').eq('clinica_id',NV.clinicaId).eq('user_id',NV.sessao.user.id).eq('segmento',seg).limit(1);
  if(r.error||r.data?.length)return;
  const nome=(typeof nomeUsuario==='function'&&nomeUsuario())||S.config.clinica||'Profissional';
  const i=await NV.sb.from('bf_profissionais').insert({clinica_id:NV.clinicaId,user_id:NV.sessao.user.id,segmento:seg,nome:String(nome).slice(0,120),
   conselho:seg==='odontologia'?'CRO':'CRBM',inscricao:'',uf:'',habilitacoes:[],ativo:true});
  if(i.error){provisao='';return}
  render();
 }catch(_){provisao=''}
}
window.bfProvisionarProfissional=provisionar;

/* Gráfico de linha simples, em SVG, sem biblioteca externa */
function grafico(pts,ref,unid){
 if(!pts.length)return '<p class="sub">Sem registros no período.</p>';
 const W=640,H=220,pl=46,pr=14,pt=14,pb=30;
 const xs=pts.map(p=>+new Date(p.d+'T12:00:00')),vs=pts.map(p=>p.v);
 let lo=Math.min(...vs),hi=Math.max(...vs);
 if(ref){if(ref.min!=null)lo=Math.min(lo,ref.min);if(ref.max!=null)hi=Math.max(hi,ref.max)}
 if(lo===hi){lo-=1;hi+=1}const pad=(hi-lo)*.12;lo-=pad;hi+=pad;
 const x0=Math.min(...xs),x1=Math.max(...xs);
 const X=t=>pl+(x1===x0?(W-pl-pr)/2:(t-x0)/(x1-x0)*(W-pl-pr)),Y=v=>pt+(hi-v)/(hi-lo)*(H-pt-pb);
 let faixa='';
 if(ref&&(ref.min!=null||ref.max!=null)){const a=Y(ref.max!=null?ref.max:hi),b=Y(ref.min!=null?ref.min:lo);faixa='<rect x="'+pl+'" y="'+a.toFixed(1)+'" width="'+(W-pl-pr)+'" height="'+Math.max(0,b-a).toFixed(1)+'" fill="#2e9d5b" opacity=".08"/>'}
 const linha=pts.map((p,i)=>(i?'L':'M')+X(xs[i]).toFixed(1)+' '+Y(p.v).toFixed(1)).join(' ');
 const eixo=[0,.5,1].map(f=>{const v=lo+(hi-lo)*(1-f),y=pt+f*(H-pt-pb);return '<text x="'+(pl-6)+'" y="'+(y+4).toFixed(1)+'" text-anchor="end" font-size="11" fill="#8a90a2">'+fmt(v,1)+'</text><line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y.toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="#eceef4"/>'}).join('');
 const marcas=pts.map((p,i)=>'<circle cx="'+X(xs[i]).toFixed(1)+'" cy="'+Y(p.v).toFixed(1)+'" r="4" fill="#fff" stroke="var(--acc)" stroke-width="2"><title>'+E(dBr(p.d)+': '+fmt(p.v,2)+' '+(unid||''))+'</title></circle>').join('');
 const datas=[pts[0],pts[pts.length-1]].map((p,i)=>'<text x="'+X(+new Date(p.d+'T12:00:00')).toFixed(1)+'" y="'+(H-8)+'" font-size="11" fill="#8a90a2" text-anchor="'+(i?'end':'start')+'">'+E(dBr(p.d))+'</text>').join('');
 return '<svg class="bfbs-graf" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Gráfico de evolução">'+eixo+faixa+'<path d="'+linha+'" fill="none" stroke="var(--acc)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>'+marcas+datas+'</svg>';
}
function mini(vs){if(vs.length<2)return '';const lo=Math.min(...vs),hi=Math.max(...vs)||1,r=hi-lo||1;
 return '<svg width="70" height="20" viewBox="0 0 70 20" aria-hidden="true"><path d="'+vs.map((v,i)=>(i?'L':'M')+(i/(vs.length-1)*66+2).toFixed(1)+' '+(17-(v-lo)/r*14).toFixed(1)).join(' ')+'" fill="none" stroke="var(--acc)" stroke-width="1.6"/></svg>'}

/* ---------- Telas ---------- */
const ABAS=[['geral','Visão geral'],['exames','Exames'],['metricas','Peso e GLP-1'],['bioimpedancia','Bioimpedância'],['biorressonancia','Biorressonância'],['receitas','Receitas'],['aplicacoes','Aplicações'],['evolucao','Gráficos']];
function cab(){
 const ps=az(S.pacientes||[]);
 const op=ps.map(p=>'<option value="'+E(p.id)+'"'+(String(p.id)===String(B.pid)?' selected':'')+'>'+E(p.nome)+(p.cpf?' · '+E(p.cpf):'')+'</option>').join('');
 return '<div class="phead"><div><h1>Biomedicina <span class="bfbs-fino">Saúde integrada</span></h1><p class="sub">Exames, métricas, receitas, aplicações e evolução de cada paciente.</p></div>'+
  '<label class="bfbs-pac">Paciente<select id="bfbs-pac" onchange="BFBS.paciente(this.value)"><option value="">Escolha o paciente</option>'+op+'</select></label></div>';
}
function painelGeral(){
 const ps=S.pacientes||[],h=hoje();
 const ag=(S.agendamentos||[]).filter(a=>a.data===h);
 const aplHoje=(S.bioAplicacoes||[]).filter(a=>a.data===h).length;
 const fora=(S.bioExames||[]).filter(r=>{const p=S.pacientes.find(x=>String(x.id)===String(r.pacienteId));return ['acima','abaixo'].includes(classe(r,p))});
 const recentes=fora.sort((a,b)=>String(b.data).localeCompare(a.data)).slice(0,8);
 const saldo=estoqueBaixo();
 const k=(n,t,s,cls='')=>'<div class="kpi bfbs-kpi '+cls+'"><small>'+t+'</small><b>'+n+'</b><span>'+s+'</span></div>';
 return '<div class="grid g4">'+k(ps.length,'Pacientes','cadastrados')+k(ag.length,'Atendimentos hoje',ag.filter(a=>/confirm/i.test(a.status||'')).length+' confirmados')+
  k(aplHoje,'Aplicações hoje','registradas nesta tela')+k(saldo.length,'Alertas de estoque','produtos sem saldo ou vencendo',saldo.length?'r':'')+'</div>'+
  '<div class="grid g2" style="margin-top:16px"><div class="card"><h3>Agenda de hoje</h3>'+(ag.length?'<div class="tw"><table class="tbl"><thead><tr><th>Horário</th><th>Paciente</th><th>Procedimento</th><th>Situação</th></tr></thead><tbody>'+
  ag.sort((a,b)=>String(a.hora).localeCompare(b.hora)).map(a=>'<tr><td>'+E(a.hora)+'</td><td><button class="lnk" onclick="BFBS.paciente(\''+E(a.pacienteId)+'\')">'+E(S.pacientes.find(p=>String(p.id)===String(a.pacienteId))?.nome||'Paciente')+'</button></td><td>'+E(a.procedimento||'')+'</td><td>'+E(a.status||'')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="sub">Nenhum horário marcado para hoje.</p>')+'</div>'+
  '<div class="card"><h3>Exames fora da referência</h3>'+(recentes.length?'<div class="tw"><table class="tbl"><thead><tr><th>Paciente</th><th>Exame</th><th>Resultado</th><th>Coleta</th></tr></thead><tbody>'+
  recentes.map(r=>{const p=S.pacientes.find(x=>String(x.id)===String(r.pacienteId));return '<tr><td><button class="lnk" onclick="BFBS.paciente(\''+E(r.pacienteId)+'\',\'exames\')">'+E(p?.nome||'Paciente')+'</button></td><td>'+E(r.nome)+'</td><td><span class="badge '+ROT[classe(r,p)][1]+'">'+fmt(num(r.valor),3)+' '+E(r.unidade)+'</span></td><td>'+dBr(r.data)+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="sub">Nenhum resultado fora da faixa registrado.</p>')+'</div></div>'+
  (saldo.length?'<div class="card" style="margin-top:16px"><h3>Estoque de ativos</h3><ul class="bfbs-lista">'+saldo.map(s=>'<li>'+E(s)+'</li>').join('')+'</ul></div>':'')+
  producao()+retornos();
}
/* Indicadores do mês, a partir do que já está registrado: agenda, aplicações,
   estoque e financeiro. Nada é digitado de novo. */
function producao(){
 const mes=hoje().slice(0,7),noMes=d=>String(d||'').slice(0,7)===mes;
 const atend=(S.agendamentos||[]).filter(a=>noMes(a.data)&&atendido(a));
 const apl=(S.bioAplicacoes||[]).filter(a=>noMes(a.data));
 const cons=(S.movEstoque||[]).filter(m=>noMes(m.data)&&(+m.qtd||0)<0&&m.clienteId!=null&&m.clienteId!=='');
 const est=(S.movEstoque||[]).filter(m=>noMes(m.data)&&m.tipo==='Estorno'&&m.clienteId);
 const custoDe=m=>{const p=(S.produtos||[]).find(x=>String(x.id)===String(m.produtoId));return Math.abs(+m.qtd||0)*(Number(p?.custo)||0)};
 const custo=cons.reduce((t,m)=>t+custoDe(m),0)-est.reduce((t,m)=>t+custoDe(m),0);
 const pago=l=>{if(typeof pagoEf==='function')return Number(pagoEf(l))||0;const v=Number(l.valorPago);return Number.isFinite(v)&&v>0?v:(/pago/i.test(l.statusOrig||'')?Number(l.valor)||0:0)};
 const recebido=(S.lancamentos||[]).filter(l=>noMes(l.pagamento)).reduce((t,l)=>t+pago(l),0);
 const porProc=new Map();[...atend.map(a=>a.procedimento),...apl.map(a=>a.procedimento||a.produto)].forEach(n=>{n=String(n||'Sem nome').trim()||'Sem nome';porProc.set(n,(porProc.get(n)||0)+1)});
 const top=[...porProc.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8);
 const k=(n,t,s)=>'<div class="kpi bfbs-kpi"><small>'+t+'</small><b>'+n+'</b><span>'+s+'</span></div>';
 return '<div class="card" style="margin-top:16px"><h3>Produção do mês</h3><div class="grid g4">'+k(atend.length,'Atendimentos realizados','marcados como atendidos na agenda')+k(apl.length,'Aplicações','registradas nesta área')+
  k(dinheiro(custo),'Custo dos produtos usados','pelo custo cadastrado no estoque')+k(dinheiro(recebido),'Recebido no mês','pelo financeiro')+'</div>'+
  (top.length?'<div class="tw" style="margin-top:12px"><table class="tbl"><thead><tr><th>Procedimento</th><th class="num">Quantidade no mês</th></tr></thead><tbody>'+top.map(([n,q])=>'<tr><td>'+E(n)+'</td><td class="num">'+q+'</td></tr>').join('')+'</tbody></table></div>':'')+
  '<p class="sub">Produto sem custo cadastrado entra como zero. O recebido inclui todos os serviços da clínica.</p></div>';
}
function retornos(){
 const h=hoje(),lim=new Date(Date.now()+14*864e5).toISOString().slice(0,10);
 const nome=id=>S.pacientes.find(p=>String(p.id)===String(id))?.nome||'Paciente';
 const L=[];
 [...(S.avaliacoes||[]),...(S.bioMetricas||[])].filter(m=>m.proxima&&m.proxima<=lim).forEach(m=>{
  const marcado=(S.agendamentos||[]).some(a=>String(a.pacienteId)===String(m.pacienteId)&&a.data>=h);
  const mais=[...(S.avaliacoes||[]),...(S.bioMetricas||[])].some(x=>String(x.pacienteId)===String(m.pacienteId)&&x.data>m.data);
  if(!mais)L.push({pid:m.pacienteId,d:m.proxima,t:'Avaliação de acompanhamento'+(marcado?' (já tem horário marcado)':' (sem horário marcado)')})});
 let pac=[];try{pac=[...new Set((S.tratamentos||[]).map(t=>t.pacienteId))].flatMap(id=>typeof pacotesAbertos==='function'?pacotesAbertos(id).map(t=>({pid:id,t})):[])}catch(_){pac=[]}
 pac.forEach(({pid,t})=>{if(!(S.agendamentos||[]).some(a=>String(a.pacienteId)===String(pid)&&a.data>=h))L.push({pid,d:'',t:(t.procedimento||'Pacote')+': '+(t.sessoesRealizadas||0)+' de '+(t.sessoesTotal||'?')+' sessões, sem próximo horário'})});
 if(!L.length)return '';
 return '<div class="card" style="margin-top:16px"><h3>Retornos e acompanhamentos</h3><div class="tw"><table class="tbl"><thead><tr><th>Paciente</th><th>Data</th><th>O que falta</th></tr></thead><tbody>'+
  L.sort((a,b)=>String(a.d||'9').localeCompare(b.d||'9')).slice(0,15).map(x=>'<tr><td><button class="lnk" onclick="BFBS.paciente(\''+E(x.pid)+'\')">'+E(nome(x.pid))+'</button></td><td>'+(x.d?dBr(x.d):'')+'</td><td>'+E(x.t)+'</td></tr>').join('')+'</tbody></table></div></div>';
}
function saldoDe(pid){return (S.movEstoque||[]).filter(m=>String(m.produtoId)===String(pid)).reduce((t,m)=>t+(+m.qtd||0),0)}
function lotesDe(pid){const m=new Map();(S.movEstoque||[]).filter(x=>String(x.produtoId)===String(pid)&&x.lote).forEach(x=>{const l=m.get(x.lote)||{lote:x.lote,validade:x.validade||'',qtd:0};l.qtd+=(+x.qtd||0);if(x.validade)l.validade=x.validade;m.set(x.lote,l)});return [...m.values()]}
function estoqueBaixo(){const out=[],h=hoje(),lim=new Date(Date.now()+30*864e5).toISOString().slice(0,10);
 (S.produtos||[]).forEach(p=>{const s=saldoDe(p.id);if(s<=0&&(S.movEstoque||[]).some(m=>String(m.produtoId)===String(p.id)))out.push(p.nome+': sem saldo');
  lotesDe(p.id).forEach(l=>{if(l.qtd>0&&l.validade&&l.validade<=lim)out.push(p.nome+', lote '+l.lote+(l.validade<h?': vencido em ':': vence em ')+dBr(l.validade))})});return out.slice(0,12)}
function fichaPac(p){
 const m=medidas(p.id).filter(x=>x.peso).sort((a,b)=>String(b.data).localeCompare(a.data))[0];
 const alerta=typeof anaFaixa==='function'?anaFaixa(p.id,1):'';
 const ag=agAtual();const faixaAg=ag?'<div class="note bfbs-atend"><b>Atendimento '+(atendido(ag)?'realizado':'em andamento')+'</b> · '+dBr(ag.data)+' às '+E(ag.hora||'')+' · '+E(ag.procedimento||'')+(atendido(ag)?'':' <button class="btn sm" onclick="BFBS.concluir()">Concluir atendimento</button>')+'</div>':'';
 const an=(S.anamneses||[]).filter(a=>String(a.pacienteId)===String(p.id)).sort((a,b)=>String(b.data).localeCompare(a.data))[0];
 const resp=q=>{const r=(an?.respostas||[]).find(x=>new RegExp(q,'i').test(semAcento(x.q)));return r?.a||''};
 const ini=String(p.nome||'?').split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
 return '<div class="card bfbs-ficha"><span class="av lg">'+E(ini)+'</span><div class="bfbs-fid"><b>'+E(p.nome)+'</b><small>'+[p.cpf?'CPF '+E(p.cpf):'',idade(p),E(p.sexo||''),E(p.celular||'')].filter(Boolean).join(' · ')+'</small></div>'+
  '<div class="bfbs-chips"><span><small>Alergias</small>'+E(resp('alerg')||'Não informadas')+'</span><span><small>Medicamentos em uso</small>'+E(resp('medicament')||'Não informados')+'</span><span><small>Último peso</small>'+(m?.peso?fmt(m.peso,1)+' kg em '+dBr(m.data):'Sem registro')+'</span></div>'+
  '<div class="bfbs-acoes"><button class="btn ghost sm" onclick="go(\'paciente\',\''+E(p.id)+'\')">Abrir ficha completa</button>'+(typeof goPront==='function'?'<button class="btn ghost sm" onclick="goPront(\''+E(p.id)+'\')">Prontuário</button>':'')+(podeTela('estetmapa')?'<button class="btn ghost sm" onclick="go(\'estetmapa\')">Mapa estético</button>':'')+'</div></div>'+alerta+faixaAg;
}
function abas(){return '<div class="tabs bfbs-tabs">'+ABAS.map(([k,l])=>'<button class="'+(B.aba===k?'on':'')+'" onclick="BFBS.aba(\''+k+'\')">'+l+'</button>').join('')+'</div>'}

/* Exames */
function exames(p){
 const L=doPac('bioExames');
 const porK=new Map();L.forEach(r=>{const k=r.k||('livre:'+semAcento(r.nome));(porK.get(k)||porK.set(k,[]).get(k)).push(r)});
 const linhasHist=[...porK.values()].map(rs=>{rs.sort((a,b)=>String(a.data).localeCompare(b.data));const u=rs[rs.length-1];const f=refDe(u,p);const c=classe(u,p);
  return '<tr><td><button class="lnk" onclick="BFBS.grafExame(\''+E(u.k||'livre:'+semAcento(u.nome))+'\')">'+E(u.nome)+'</button></td><td class="num"><b>'+E(fmt(num(u.valor),3)||u.valor)+'</b></td><td>'+E(u.unidade)+'</td><td>'+E(faixaTxt(f))+(f?'<small class="bfbs-fonte">'+(f.fonte==='laudo'?'do laudo':'biblioteca'+(f.semSexo?', sem sexo no cadastro':''))+'</small>':'')+'</td><td>'+dBr(u.data)+'</td><td>'+mini(rs.map(r=>num(r.valor)).filter(v=>v!=null))+'</td><td>'+(c?'<span class="badge '+ROT[c][1]+'">'+ROT[c][0]+'</span>':'<span class="badge b-mut">Sem faixa</span>')+'</td><td><button class="lnk" onclick="BFBS.excluir(\'bioExames\',\''+E(u.id)+'\')">Excluir</button></td></tr>'}).join('');
 const dl='<datalist id="bfbs-catalogo">'+CAT.map(c=>'<option value="'+E(c[1])+'">'+E(G[c[2]])+'</option>').join('')+'</datalist>';
 const linhas=B.linhas.map((l,i)=>{const c=l.k?CATK[l.k]:null;const f=l.k?faixa(l.k,p):null;
  return '<tr><td><input class="inp" list="bfbs-catalogo" value="'+E(l.nome)+'" onchange="BFBS.linha('+i+',\'nome\',this.value)" placeholder="Nome do exame">'+(l.pdf?'<small class="bfbs-fonte">lido do PDF, confira</small>':'')+'</td>'+
  '<td><input class="inp num" inputmode="decimal" value="'+E(l.valor)+'" onchange="BFBS.linha('+i+',\'valor\',this.value)"></td>'+
  '<td><input class="inp" value="'+E(l.unidade??(c?c[3]:''))+'" onchange="BFBS.linha('+i+',\'unidade\',this.value)"></td>'+
  '<td><div class="bfbs-ref"><input class="inp" inputmode="decimal" placeholder="mín." value="'+E(l.refMin)+'" onchange="BFBS.linha('+i+',\'refMin\',this.value)"><input class="inp" inputmode="decimal" placeholder="máx." value="'+E(l.refMax)+'" onchange="BFBS.linha('+i+',\'refMax\',this.value)"></div><small class="bfbs-fonte">'+(f?'Biblioteca: '+E(faixaTxt(f)):'Informe a faixa do laudo')+'</small></td>'+
  '<td><button class="lnk" onclick="BFBS.tiraLinha('+i+')">Remover</button></td></tr>'}).join('');
 return '<div class="card"><div class="phead"><div><h3>Lançar resultados</h3><p class="sub">Digite os valores ou leia o PDF do laudo. A faixa do laudo, quando informada, prevalece sobre a biblioteca.</p></div>'+
  '<div class="bfbs-acoes"><label class="btn soft sm" style="cursor:pointer">'+(B.lendo?'Lendo o PDF…':'Ler PDF do laudo')+'<input type="file" accept="application/pdf" hidden onchange="BFBS.lerPdf(this.files[0]);this.value=\'\'"></label>'+
  '<button class="btn ghost sm" onclick="BFBS.grupo()">Adicionar grupo</button><button class="btn ghost sm" onclick="BFBS.novaLinha()">Adicionar exame</button></div></div>'+
  '<div class="fgrid bfbs-g3"><label>Data da coleta<input type="date" id="bfbs-exdata" value="'+hoje()+'"></label><label>Laboratório<input id="bfbs-exlab" placeholder="Nome do laboratório"></label><label>Grupo para adicionar<select id="bfbs-exgrupo">'+Object.entries(G).map(([k,n])=>'<option value="'+k+'">'+n+'</option>').join('')+'</select></label></div>'+dl+
  (B.linhas.length?'<div class="tw"><table class="tbl bfbs-tabexame"><thead><tr><th>Exame</th><th>Resultado</th><th>Unidade</th><th>Referência do laudo</th><th></th></tr></thead><tbody>'+linhas+'</tbody></table></div><div class="bfbs-acoes" style="margin-top:12px"><button class="btn" onclick="BFBS.salvarExames()">Salvar resultados</button><button class="btn ghost" onclick="BFBS.limparLinhas()">Cancelar</button></div>':'<p class="sub" style="margin-top:12px">Nenhum exame na lista. Use os botões acima.</p>')+'</div>'+
  '<div class="card"><h3>Exames e biomarcadores</h3>'+(linhasHist?'<div class="tw"><table class="tbl"><thead><tr><th>Exame</th><th class="num">Último</th><th>Unidade</th><th>Referência</th><th>Coleta</th><th>Tendência</th><th>Situação</th><th></th></tr></thead><tbody>'+linhasHist+'</tbody></table></div>':'<p class="sub">Nenhum resultado registrado.</p>')+
  '<div class="note bfbs-aviso">'+E(FONTE)+' Resultado dentro da faixa não comprova saúde, e fora da faixa não é diagnóstico. A interpretação é da profissional habilitada.</div></div>';
}
/* Leitura do PDF do laudo, no próprio aparelho */
async function textoPdf(arq){
 const lib=await carregarPdfJs();const doc=await lib.getDocument({data:new Uint8Array(await arq.arrayBuffer())}).promise;const linhas=[];
 for(let n=1;n<=Math.min(doc.numPages,30);n++){const c=await (await doc.getPage(n)).getTextContent();const porY=new Map();
  c.items.forEach(it=>{const y=Math.round(it.transform[5]/3);(porY.get(y)||porY.set(y,[]).get(y)).push(it)});
  [...porY.entries()].sort((a,b)=>b[0]-a[0]).forEach(([,its])=>linhas.push(its.sort((a,b)=>a.transform[4]-b.transform[4]).map(i=>i.str).join(' ').replace(/\s+/g,' ').trim()))}
 return linhas.filter(Boolean);
}
/* Leucócitos e plaquetas costumam vir em mil por microlitro (7,5 ou 245).
   A biblioteca está por microlitro: valor e faixa abaixo de mil sobem para a
   mesma escala, e a tela avisa. */
function escalaMil(k,v,a,b){if(CATK[k]?.[3]!=='/µL'||v==null||v>=1000)return {v,a,b,conv:false};
 const m=x=>x!=null&&x<1000?x*1000:x;return {v:v*1000,a:m(a),b:m(b),conv:true}}
function extrair(linhas){
 const alias=[];CAT.forEach(c=>String(c[5]).split(',').forEach(a=>alias.push([semAcento(a.trim()),c])));
 alias.sort((a,b)=>b[0].length-a[0].length);
 const achados=new Map(),usadas=new Set();
 const NUM=/(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)/;
 linhas.forEach((ln,ix)=>{const s=semAcento(ln);
  for(const [a,c] of alias){if(achados.has(c[0])||usadas.has(ix))continue;
   const re=new RegExp('(^|[^a-z0-9])'+a.replace(/[.*+?^${}()|[\]\\-]/g,'\\$&')+'($|[^a-z0-9])');const m=re.exec(s);if(!m)continue;
   const resto=ln.slice(m.index+m[0].length);const v=NUM.exec(resto);if(!v)continue;
   let valor=num(v[1]);if(valor==null)continue;
   const depois=resto.slice(v.index+v[0].length);const fx=/(\d+(?:[.,]\d+)?)\s*(?:a|até|-|–)\s*(\d+(?:[.,]\d+)?)/i.exec(depois);
   const n=escalaMil(c[0],valor,fx?num(fx[1]):null,fx?num(fx[2]):null);
   achados.set(c[0],{k:c[0],nome:c[1],valor:fmt(n.v,4),unidade:c[3],refMin:n.a==null?'':fmt(n.a,4),refMax:n.b==null?'':fmt(n.b,4),pdf:true});usadas.add(ix);break}});
 return [...achados.values()];
}

/* Métricas, peso e GLP-1 */
function metricas(p){
 const L=medidas(B.pid).sort((a,b)=>String(b.data).localeCompare(a.data));
 return '<div class="card"><h3>Novo registro</h3><p class="sub">Peso e cintura ficam também na aba Avaliação da ficha da paciente: é o mesmo registro.</p><div class="fgrid bfbs-g4">'+
  '<label>Data<input type="date" id="bfbs-mdata" value="'+hoje()+'"></label><label>Peso (kg)<input id="bfbs-mpeso" inputmode="decimal"></label><label>Altura (cm)<input id="bfbs-malt" inputmode="decimal" value="'+E(L.find(x=>x.altura)?.altura||'')+'"></label><label>Cintura (cm)<input id="bfbs-mcint" inputmode="decimal"></label>'+
  '<label>Pressão (máxima)<input id="bfbs-mpas" inputmode="numeric" placeholder="mmHg"></label><label>Pressão (mínima)<input id="bfbs-mpad" inputmode="numeric" placeholder="mmHg"></label><label>Glicemia capilar (mg/dL)<input id="bfbs-mgli" inputmode="numeric"></label><label>Profissional<select id="bfbs-mprof">'+profs()+'</select></label></div>'+
  '<fieldset class="bfbs-fs"><legend>Acompanhamento de GLP-1 (preencha se a paciente usa)</legend><div class="fgrid bfbs-g4"><label>Produto<input id="bfbs-gprod" list="bfbs-produtos" placeholder="Nome comercial ou princípio ativo"></label><label>Dose administrada<input id="bfbs-gdose" placeholder="Ex.: valor e unidade"></label><label>Lote<input id="bfbs-glote"></label><label>Próxima avaliação<input type="date" id="bfbs-gprox"></label>'+
  '<label class="full">Reações relatadas e observações<textarea id="bfbs-gobs" rows="2"></textarea></label></div><p class="sub">O sistema registra o que foi feito. Não sugere dose nem decide o tratamento.</p></fieldset>'+
  '<div class="bfbs-acoes"><button class="btn" onclick="BFBS.salvarMetrica()">Salvar registro</button></div></div>'+
  '<div class="card"><h3>Histórico</h3>'+(L.length?'<div class="tw"><table class="tbl"><thead><tr><th>Data</th><th class="num">Peso</th><th class="num">IMC</th><th class="num">Cintura</th><th>Pressão</th><th>GLP-1</th><th>Observações</th><th></th></tr></thead><tbody>'+
  L.map(m=>{const imc=m.peso&&m.altura?m.peso/Math.pow(m.altura/100,2):null;return '<tr><td>'+dBr(m.data)+'</td><td class="num">'+(m.peso?fmt(m.peso,1)+' kg':'')+'</td><td class="num">'+(imc?fmt(imc,1):'')+'</td><td class="num">'+(m.cintura?fmt(m.cintura,1)+' cm':'')+'</td><td>'+(m.pas?E(m.pas+'/'+(m.pad||'')):'')+'</td><td>'+E([m.glpProduto,m.glpDose,m.glpLote?'lote '+m.glpLote:''].filter(Boolean).join(' · '))+'</td><td>'+E(m.glpObs||(m.col==='avaliacoes'?[m.obs,m.pele,m.flacidez].filter(Boolean).join(' · '):''))+(m.proxima?'<small class="bfbs-fonte">Próxima avaliação: '+dBr(m.proxima)+'</small>':'')+'</td><td><button class="lnk" onclick="BFBS.excluir(\''+m.col+'\',\''+E(m.id)+'\')">Excluir</button></td></tr>'}).join('')+'</tbody></table></div>':'<p class="sub">Sem registros.</p>')+
  '<p class="sub">IMC = peso em quilos dividido pela altura em metros ao quadrado.</p></div>'+
  '<div class="card"><h3>Peso ao longo do tempo</h3>'+grafico(L.filter(x=>x.peso).map(x=>({d:x.data,v:+x.peso})).reverse(),null,'kg')+'</div>';
}
function profs(){const L=(S.profissionais||[]).filter(p=>p.ativo!==false);const eu=typeof nomeUsuario==='function'?nomeUsuario():'';
 const nomes=[...new Set([eu,...L.map(p=>p.nome)].filter(Boolean))];return nomes.map(n=>'<option>'+E(n)+'</option>').join('')}

/* Bioimpedância e biorressonância */
const BIO=[['peso','Peso','kg'],['gordura','Gordura corporal','%'],['massaMuscular','Massa muscular','kg'],['massaMagra','Massa magra','kg'],['agua','Água corporal','%'],['visceral','Gordura visceral','nível'],['tmb','Taxa metabólica basal','kcal'],['idadeMet','Idade metabólica','anos']];
function bioimpedancia(){
 const L=doPac('bioAvaliacoes').filter(a=>a.tipo==='bioimpedancia').sort((a,b)=>String(b.data).localeCompare(a.data));
 return '<div class="card"><h3>Nova avaliação de bioimpedância</h3><div class="fgrid bfbs-g4"><label>Data<input type="date" id="bfbs-bdata" value="'+hoje()+'"></label><label>Equipamento<input id="bfbs-bequip" value="'+E(L[0]?.equipamento||'')+'" placeholder="Marca e modelo"></label>'+
  BIO.map(([k,n,u])=>'<label>'+n+' ('+u+')<input id="bfbs-b'+k+'" inputmode="decimal"></label>').join('')+'<label class="full">Observações<textarea id="bfbs-bobs" rows="2"></textarea></label></div>'+
  '<div class="bfbs-acoes"><button class="btn" onclick="BFBS.salvarBio(\'bioimpedancia\')">Salvar avaliação</button></div></div>'+
  '<div class="card"><h3>Comparativo</h3>'+(L.length?'<div class="tw"><table class="tbl"><thead><tr><th>Indicador</th>'+L.slice(0,5).map(a=>'<th class="num">'+dBr(a.data)+'</th>').join('')+'</tr></thead><tbody>'+
  BIO.map(([k,n,u])=>'<tr><td>'+n+' <small class="bfbs-fonte">'+u+'</small></td>'+L.slice(0,5).map(a=>'<td class="num">'+(a[k]!=null&&a[k]!==''?fmt(a[k],1):'')+'</td>').join('')+'</tr>').join('')+
  '<tr><td>Equipamento</td>'+L.slice(0,5).map(a=>'<td class="num">'+E(a.equipamento||'')+'</td>').join('')+'</tr></tbody></table></div><div class="bfbs-acoes" style="margin-top:10px">'+L.map(a=>'<button class="lnk" onclick="BFBS.excluir(\'bioAvaliacoes\',\''+E(a.id)+'\')">Excluir a de '+dBr(a.data)+'</button>').join(' ')+'</div>':'<p class="sub">Sem avaliações.</p>')+
  '<p class="sub">Compare avaliações feitas no mesmo equipamento: aparelhos diferentes medem de formas diferentes.</p></div>'+
  '<div class="card"><h3>Gordura corporal (%)</h3>'+grafico(L.filter(a=>a.gordura!=null&&a.gordura!=='').map(a=>({d:a.data,v:+a.gordura})).reverse(),null,'%')+'</div>';
}
function biorressonancia(){
 const L=doPac('bioAvaliacoes').filter(a=>a.tipo==='biorressonancia').sort((a,b)=>String(b.data).localeCompare(a.data));
 return '<div class="card"><h3>Novo registro de biorressonância</h3><div class="fgrid"><label>Data<input type="date" id="bfbs-rdata" value="'+hoje()+'"></label><label>Equipamento<input id="bfbs-requip" value="'+E(L[0]?.equipamento||'')+'"></label>'+
  '<label class="full">Parâmetros apresentados pelo aparelho<textarea id="bfbs-rpar" rows="4" placeholder="Copie aqui o que o relatório do aparelho mostrou"></textarea></label><label class="full">Observações da profissional<textarea id="bfbs-robs" rows="3"></textarea></label></div>'+
  '<div class="bfbs-acoes"><button class="btn" onclick="BFBS.salvarBio(\'biorressonancia\')">Salvar registro</button></div>'+
  '<div class="note bfbs-aviso">A biorressonância não equivale a exame laboratorial validado e não serve como diagnóstico. O registro guarda a origem dos dados: aparelho e data.</div></div>'+
  '<div class="card"><h3>Registros</h3>'+(L.length?L.map(a=>'<div class="bfbs-reg"><b>'+dBr(a.data)+(a.equipamento?' · '+E(a.equipamento):'')+'</b><p>'+E(a.parametros||'').replace(/\n/g,'<br>')+'</p>'+(a.obs?'<p class="sub">'+E(a.obs)+'</p>':'')+'<button class="lnk" onclick="BFBS.excluir(\'bioAvaliacoes\',\''+E(a.id)+'\')">Excluir</button></div>').join(''):'<p class="sub">Sem registros.</p>')+'</div>';
}

/* Receitas de suplementos e de manipulados, com modelos da profissional */
const VIAS=['Oral','Sublingual','Tópica','Intramuscular','Subcutânea','Endovenosa','Intradérmica','Nasal','Outra'];
function receitas(){
 const R=B.rec,manip=R.tipo==='manipulados';
 const modelos=(S.bioModelos||[]).filter(m=>m.tipo===R.tipo);
 const L=doPac('bioReceitas').sort((a,b)=>String(b.data).localeCompare(a.data));
 const it=R.itens.map((x,i)=>'<div class="bfbs-item"><div class="fgrid bfbs-g4">'+
  '<label class="full">'+(manip?'Fórmula':'Produto ou substância')+'<input value="'+E(x.produto)+'" list="bfbs-produtos" onchange="BFBS.item('+i+',\'produto\',this.value)"></label>'+
  (manip?'<label class="full">Composição e concentração<textarea rows="2" onchange="BFBS.item('+i+',\'composicao\',this.value)">'+E(x.composicao)+'</textarea></label><label>Forma farmacêutica<input value="'+E(x.forma)+'" placeholder="Cápsula, creme, sachê…" onchange="BFBS.item('+i+',\'forma\',this.value)"></label><label>Quantidade<input value="'+E(x.quantidade)+'" onchange="BFBS.item('+i+',\'quantidade\',this.value)"></label>':'')+
  '<label>Dose<input value="'+E(x.dose)+'" onchange="BFBS.item('+i+',\'dose\',this.value)"></label><label>Via<select onchange="BFBS.item('+i+',\'via\',this.value)">'+VIAS.map(v=>'<option'+(x.via===v?' selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
  '<label>Frequência<input value="'+E(x.frequencia)+'" placeholder="Ex.: 1 vez ao dia" onchange="BFBS.item('+i+',\'frequencia\',this.value)"></label><label>Duração<input value="'+E(x.duracao)+'" placeholder="Ex.: 90 dias" onchange="BFBS.item('+i+',\'duracao\',this.value)"></label>'+
  '<label class="full">Instruções<input value="'+E(x.instrucoes)+'" onchange="BFBS.item('+i+',\'instrucoes\',this.value)"></label></div><button class="lnk" onclick="BFBS.tiraItem('+i+')">Remover item</button></div>').join('');
 return '<div class="card"><div class="seg bfbs-seg">'+[['suplementos','Suplementos'],['manipulados','Manipulados'],['aplicacao','Aplicações prontas']].map(([k,n])=>'<button class="'+(R.tipo===k?'on':'')+'" onclick="BFBS.recTipo(\''+k+'\')">'+n+'</button>').join('')+'</div>'+
  '<div class="fgrid bfbs-g3" style="margin-top:14px"><label>Usar um modelo seu<select onchange="BFBS.usarModelo(this.value)"><option value="">Começar em branco</option>'+modelos.map(m=>'<option value="'+E(m.id)+'">'+E(m.nome)+'</option>').join('')+'</select></label>'+
  (manip?'<label>Farmácia<input id="bfbs-farm" value="'+E(R.farmacia||'')+'"></label>':'<label>Data<input type="date" id="bfbs-rcdata" value="'+hoje()+'"></label>')+'<label>Profissional<select id="bfbs-rcprof">'+profs()+'</select></label></div>'+
  (it||'<p class="sub">Nenhum item. Adicione abaixo.</p>')+
  '<div class="bfbs-acoes"><button class="btn ghost sm" onclick="BFBS.novoItem()">Adicionar item</button><button class="btn ghost sm" onclick="BFBS.salvarModelo()">Salvar como modelo</button>'+
  (R.tipo==='aplicacao'?'<button class="btn ghost sm" onclick="BFBS.levarAplicacao()">Usar na aplicação</button>':'<button class="btn" onclick="BFBS.salvarReceita()">Salvar e imprimir</button>')+'</div>'+
  '<p class="sub">Os modelos são seus: o sistema não traz dose pronta. Modelos salvos: '+modelos.length+(modelos.length?' · '+modelos.map(m=>'<button class="lnk" onclick="BFBS.excluir(\'bioModelos\',\''+E(m.id)+'\')">excluir '+E(m.nome)+'</button>').join(' · '):'')+'</p></div>'+
  '<div class="card"><h3>Receitas emitidas</h3>'+(L.length?'<div class="tw"><table class="tbl"><thead><tr><th>Data</th><th>Tipo</th><th>Itens</th><th>Profissional</th><th></th></tr></thead><tbody>'+
  L.map(r=>'<tr><td>'+dBr(r.data)+'</td><td>'+(r.tipo==='manipulados'?'Manipulados':'Suplementos')+'</td><td>'+E((r.itens||[]).map(x=>x.produto).join(', '))+'</td><td>'+E(r.profissional||'')+'</td><td><button class="lnk" onclick="BFBS.imprimir(\''+E(r.id)+'\')">Imprimir</button> · <button class="lnk" onclick="BFBS.excluir(\'bioReceitas\',\''+E(r.id)+'\')">Excluir</button></td></tr>').join('')+'</tbody></table></div>':'<p class="sub">Nenhuma receita.</p>')+'</div>';
}

/* Aplicações, com lote, dose, local, lado e baixa no estoque */
const LOCAIS={deltoide:'Deltoide',gluteo:'Glúteo',vasto:'Vasto lateral da coxa',abdome:'Abdome',braco:'Face posterior do braço',antebraco:'Antebraço',outro:'Outro local'};
const LADOS={direito:'Direito',esquerdo:'Esquerdo',central:'Central',naoSeAplica:'Não se aplica'};
const PONTOS={deltoide:[[62,92],[138,92]],gluteo:[[84,190],[116,190]],vasto:[[80,248],[120,248]],abdome:[[88,160],[112,160]],braco:[[56,118],[144,118]],antebraco:[[50,160],[150,160]],outro:[[100,60],[100,60]]};
function corpo(hist){
 const ponto=(loc,lado,cls,t)=>{const pp=PONTOS[loc];if(!pp)return '';const [x,y]=lado==='esquerdo'?pp[1]:lado==='direito'?pp[0]:[(pp[0][0]+pp[1][0])/2,pp[0][1]];return '<circle cx="'+x+'" cy="'+y+'" r="'+(cls==='sel'?7:4)+'" class="bfbs-pt '+cls+'"><title>'+E(t)+'</title></circle>'};
 return '<svg viewBox="0 0 200 320" class="bfbs-corpo" role="img" aria-label="Figura do corpo, vista de frente; o lado direito da paciente aparece à esquerda da tela">'+
  '<g class="bfbs-silh"><circle cx="100" cy="36" r="22"/><rect x="72" y="62" width="56" height="112" rx="22"/><rect x="44" y="70" width="20" height="104" rx="10"/><rect x="136" y="70" width="20" height="104" rx="10"/><rect x="74" y="168" width="24" height="136" rx="12"/><rect x="102" y="168" width="24" height="136" rx="12"/></g>'+
  hist.map(a=>ponto(a.local,a.lado,'hist',dBr(a.data)+' '+(a.produto||''))).join('')+ponto(B.local,B.lado,'sel','Local escolhido')+
  '<text x="22" y="316" font-size="10" fill="#8a90a2">Direito</text><text x="178" y="316" font-size="10" fill="#8a90a2" text-anchor="end">Esquerdo</text></svg>';
}
function aplicacoes(){
 const L=doPac('bioAplicacoes').sort((a,b)=>String(b.data).localeCompare(a.data)||String(b.criadoEm).localeCompare(a.criadoEm));
 const prods=az(S.produtos||[]);const ag=agAtual();const pre=B.prefill||(ag&&!atendido(ag)?{procedimento:ag.procedimento||''}:{});
 /* Aplicações lançadas pela aba "Produtos aplicados" da ficha (estoque) também
    aparecem aqui, para o histórico não ficar dividido em duas telas. */
 const daFicha=(S.movEstoque||[]).filter(m=>String(m.clienteId)===String(B.pid)&&!m.aplicacaoId&&(+m.qtd||0)<0).map(m=>{const pr=(S.produtos||[]).find(x=>String(x.id)===String(m.produtoId));
  return {id:'',data:m.data,procedimento:m.motivo||'Produto aplicado',produto:pr?pr.nome:'Produto',lote:m.lote||'',dose:Math.abs(+m.qtd)+' '+(pr?.unidade||''),via:'',local:'',lado:'',profissional:m.profissional||'',ficha:true}});
 const H=[...L,...daFicha].sort((a,b)=>String(b.data).localeCompare(a.data));
 const T=(S.termos||[]).filter(t=>String(t.pacienteId)===String(B.pid)).sort((a,b)=>String(b.data).localeCompare(a.data));
 const cons=T.find(t=>t.tipo==='consentimento'&&t.assinatura),img=T.find(t=>t.tipo==='imagem'&&t.assinatura);
 const pid=E(B.pid);
 const termos='<div class="bfbs-status"><span class="badge '+(cons?'b-ok':'b-warn')+'">'+(cons?'Termo de consentimento assinado em '+dBr(cons.data)+(cons.procedimento?' ('+E(cons.procedimento)+')':''):'Sem termo de consentimento assinado')+'</span>'+
  '<span class="badge '+(img?'b-ok':'b-mut')+'">'+(img?'Uso de imagem autorizado em '+dBr(img.data):'Uso de imagem em publicidade não autorizado')+'</span>'+
  (typeof termoForm==='function'?(cons?'':'<button class="btn soft sm" onclick="termoForm(\''+pid+'\',\'consentimento\')">Colher termo</button>')+(img?'':'<button class="btn ghost sm" onclick="termoForm(\''+pid+'\',\'imagem\')">Autorização de imagem</button>'):'')+
  (typeof fotoDoAtendimento==='function'?'<button class="btn ghost sm" onclick="fotoDoAtendimento(\''+pid+'\')">Foto do atendimento</button>':'')+'</div>';
 return (typeof anaFaixa==='function'?anaFaixa(B.pid):'')+termos+'<div class="grid bfbs-apl"><div class="card"><h3>Registrar aplicação realizada</h3><div class="fgrid">'+
  '<label class="full">Procedimento<input id="bfbs-aproc" list="dlServ" value="'+E(pre.procedimento||'')+'" placeholder="Ex.: aplicação de vitamina"></label>'+
  '<label>Produto do estoque<select id="bfbs-aprod" onchange="BFBS.lotes(this.value)"><option value="">Produto fora do estoque</option>'+prods.map(p=>'<option value="'+E(p.id)+'"'+(pre.produtoId===p.id?' selected':'')+'>'+E(p.nome)+' (saldo '+fmt(saldoDe(p.id),2)+')</option>').join('')+'</select></label>'+
  '<label>Nome do produto (se fora do estoque)<input id="bfbs-anome" value="'+E(pre.produto||'')+'"></label>'+
  '<label>Lote<input id="bfbs-alote" list="bfbs-lotes"><datalist id="bfbs-lotes"></datalist></label><label>Validade do lote<input type="date" id="bfbs-aval"></label>'+
  '<label>Dose ou quantidade<input id="bfbs-adose" value="'+E(pre.dose||'')+'" placeholder="Ex.: 1 ampola, 2 mL"></label><label>Via<select id="bfbs-avia">'+VIAS.map(v=>'<option'+(pre.via===v?' selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
  '<label>Local<select id="bfbs-aloc" onchange="BFBS.local(this.value,null)">'+Object.entries(LOCAIS).map(([k,n])=>'<option value="'+k+'"'+(B.local===k?' selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
  '<label>Lado do paciente<select id="bfbs-alado" onchange="BFBS.local(null,this.value)">'+Object.entries(LADOS).map(([k,n])=>'<option value="'+k+'"'+(B.lado===k?' selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
  '<label>Data<input type="date" id="bfbs-adata" value="'+hoje()+'"></label><label>Profissional<select id="bfbs-aprof">'+profs()+'</select></label>'+
  '<label>Baixar do estoque (quantidade)<input id="bfbs-abaixa" inputmode="decimal" placeholder="Deixe vazio para não baixar"></label>'+
  '<label class="full">Observações e reações<textarea id="bfbs-aobs" rows="2"></textarea></label></div>'+
  '<div class="bfbs-acoes"><button class="btn" onclick="BFBS.salvarAplicacao()">Registrar aplicação</button></div><p class="sub">Registro do que foi feito. O sistema não indica produto, dose, técnica ou local. Lote vencido não é aceito.'+(ag&&!atendido(ag)?' Ao registrar, você pode concluir o atendimento da agenda: o valor vai para o financeiro e a sessão do pacote é contada.':'')+'</p></div>'+
  '<div class="card bfbs-corpocard"><h3>Locais aplicados</h3>'+corpo(L.slice(0,20))+'<p class="sub">Pontos claros: aplicações anteriores. Ponto forte: local escolhido agora.</p></div></div>'+
  '<div class="card"><h3>Histórico de aplicações</h3>'+(H.length?'<div class="tw"><table class="tbl"><thead><tr><th>Data</th><th>Procedimento</th><th>Produto e lote</th><th>Dose</th><th>Via</th><th>Local e lado</th><th>Profissional</th><th></th></tr></thead><tbody>'+
  H.map(a=>'<tr><td>'+dBr(a.data)+'</td><td>'+E(a.procedimento)+(a.ficha?'<small class="bfbs-fonte">lançado em Produtos aplicados</small>':'')+(a.agendamentoId?'<small class="bfbs-fonte">ligado ao atendimento da agenda</small>':'')+'</td><td>'+E(a.produto)+(a.lote?' · lote '+E(a.lote):'')+'</td><td>'+E(a.dose)+'</td><td>'+E(a.via)+'</td><td>'+(a.local?E((LOCAIS[a.local]||a.local)+', '+(LADOS[a.lado]||a.lado)):'')+'</td><td>'+E(a.profissional||'')+'</td><td>'+(a.ficha?'':'<button class="lnk" onclick="BFBS.estornar(\''+E(a.id)+'\')">Excluir</button>')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="sub">Nenhuma aplicação.</p>')+'</div>';
}

/* Gráficos de evolução */
function evolucao(p){
 const ops=[['peso','Peso (kg)'],['imc','IMC'],['cintura','Cintura (cm)'],['gordura','Gordura corporal (%)'],['massaMuscular','Massa muscular (kg)']];
 const ex=[...new Map(doPac('bioExames').map(r=>[r.k||'livre:'+semAcento(r.nome),r.nome])).entries()].map(([k,n])=>['ex:'+k,n]);
 const todos=[...ops,...ex];if(!todos.some(o=>o[0]===B.ind))B.ind='peso';
 const lim=B.periodo?new Date(Date.now()-B.periodo*864e5).toISOString().slice(0,10):'';
 let pts=[],ref=null,unid='';
 if(B.ind.startsWith('ex:')){const k=B.ind.slice(3);const rs=doPac('bioExames').filter(r=>(r.k||'livre:'+semAcento(r.nome))===k);
  const unidades=new Set(rs.map(r=>String(r.unidade||'').trim()));unid=[...unidades][0]||'';
  pts=rs.filter(r=>String(r.unidade||'').trim()===unid).map(r=>({d:r.data,v:num(r.valor)}));ref=refDe(rs[rs.length-1]||{},p);
  if(unidades.size>1)B.aviso='Há resultados com unidades diferentes. O gráfico mostra só os em '+(unid||'sem unidade')+'.';else B.aviso='';
 }else{B.aviso='';const ms=medidas(B.pid),bs=doPac('bioAvaliacoes').filter(a=>a.tipo==='bioimpedancia');
  if(B.ind==='peso')pts=ms.filter(m=>m.peso).map(m=>({d:m.data,v:+m.peso}));
  if(B.ind==='imc')pts=ms.filter(m=>m.peso&&m.altura).map(m=>({d:m.data,v:m.peso/Math.pow(m.altura/100,2)}));
  if(B.ind==='cintura')pts=ms.filter(m=>m.cintura).map(m=>({d:m.data,v:+m.cintura}));
  if(B.ind==='gordura'||B.ind==='massaMuscular')pts=bs.filter(a=>a[B.ind]!=null&&a[B.ind]!=='').map(a=>({d:a.data,v:+a[B.ind]}));
  unid=(ops.find(o=>o[0]===B.ind)||[])[1]||''}
 pts=pts.filter(x=>x.v!=null&&Number.isFinite(x.v)&&(!lim||x.d>=lim)).sort((a,b)=>String(a.d).localeCompare(b.d));
 return '<div class="card"><div class="filters"><label>Indicador<select onchange="BFBS.ind(this.value)">'+todos.map(([k,n])=>'<option value="'+E(k)+'"'+(B.ind===k?' selected':'')+'>'+E(n)+'</option>').join('')+'</select></label>'+
  '<label>Período<select onchange="BFBS.periodo(this.value)">'+[[90,'Últimos 3 meses'],[180,'Últimos 6 meses'],[365,'Último ano'],[0,'Todo o histórico']].map(([v,n])=>'<option value="'+v+'"'+(B.periodo===v?' selected':'')+'>'+n+'</option>').join('')+'</select></label></div>'+
  (B.aviso?'<div class="note bfbs-aviso">'+E(B.aviso)+'</div>':'')+grafico(pts,ref,unid)+(ref?'<p class="sub">Faixa verde: referência '+(ref.fonte==='laudo'?'do último laudo':'da biblioteca')+' ('+E(faixaTxt(ref))+').</p>':'')+'</div>';
}

function tela(){
 garantir();provisionar();
 const p=pacAtual();if(B.pid&&!p){B.pid='';B.aba='geral'}
 let corpoHtml;
 if(!p)corpoHtml=painelGeral();
 else{const f={geral:()=>resumoPac(p),exames:()=>exames(p),metricas:()=>metricas(p),bioimpedancia:()=>bioimpedancia(),biorressonancia:()=>biorressonancia(),receitas:()=>receitas(),aplicacoes:()=>aplicacoes(),evolucao:()=>evolucao(p)}[B.aba]||(()=>resumoPac(p));
  corpoHtml=fichaPac(p)+abas()+'<div class="bfbs-corpo-aba">'+f()+'</div>'}
 const dlp='<datalist id="bfbs-produtos">'+az(S.produtos||[]).map(x=>'<option value="'+E(x.nome)+'">').join('')+'</datalist>';
 return '<div class="page bfbs">'+cab()+corpoHtml+dlp+'</div>';
}
function resumoPac(p){
 const ex=doPac('bioExames'),ap=doPac('bioAplicacoes'),rc=doPac('bioReceitas'),me=medidas(p.id).filter(m=>m.peso);
 const linha=[...ex.map(r=>({d:r.data,t:'Exame: '+r.nome+' '+(fmt(num(r.valor),3)||r.valor)+' '+(r.unidade||'')})),...ap.map(a=>({d:a.data,t:'Aplicação: '+(a.produto||a.procedimento||'')+' ('+(LOCAIS[a.local]||'')+', '+(LADOS[a.lado]||'')+')'})),
  ...rc.map(r=>({d:r.data,t:'Receita de '+(r.tipo==='manipulados'?'manipulados':'suplementos')})),...me.map(m=>({d:m.data,t:'Registro de peso'+(m.peso?': '+fmt(m.peso,1)+' kg':'')})),
  ...doPac('bioAvaliacoes').map(a=>({d:a.data,t:a.tipo==='bioimpedancia'?'Bioimpedância':'Biorressonância'}))].sort((a,b)=>String(b.d).localeCompare(a.d)).slice(0,14);
 /* O prontuário central reúne tudo: agenda, anamnese, evolução, fotos, termos,
    exames anexados, financeiro e os registros desta área. */
 let central=null;try{if(typeof prontEventos==='function')central=prontEventos(p).slice(0,25)}catch(_){central=null}
 const atalho=(k,n)=>'<button class="bfbs-atalho" onclick="BFBS.aba(\''+k+'\')">'+n+'</button>';
 const ext=(f,n)=>'<button class="bfbs-atalho" onclick="'+f+'">'+n+'</button>';
 const pid=E(p.id);
 let pac=[];try{pac=typeof pacotesAbertos==='function'?pacotesAbertos(p.id)||[]:[]}catch(_){pac=[]}
 return '<div class="grid g2"><div class="card"><h3>Ações rápidas</h3><div class="bfbs-atalhos">'+atalho('exames','Lançar exames')+atalho('metricas','Registrar peso')+atalho('aplicacoes','Registrar aplicação')+atalho('receitas','Nova receita')+atalho('bioimpedancia','Bioimpedância')+atalho('evolucao','Ver gráficos')+
  (typeof anaRapida==='function'?ext('anaRapida(\''+pid+'\')','Anamnese'):'')+(typeof fotoDoAtendimento==='function'?ext('fotoDoAtendimento(\''+pid+'\')','Foto do atendimento'):'')+
  (typeof termoForm==='function'?ext('termoForm(\''+pid+'\',\'consentimento\')','Termo de consentimento')+ext('termoForm(\''+pid+'\',\'imagem\')','Autorização de imagem'):'')+
  ext('BFBS.ficha(\''+pid+'\',\'sessoes\')','Pacotes e sessões')+ext('BFBS.ficha(\''+pid+'\',\'financeiro\')','Financeiro')+'</div>'+
  (pac.length?'<h3 style="margin-top:16px">Pacotes em andamento</h3><ul class="bfbs-lista">'+pac.map(t=>'<li>'+E(t.procedimento||'Pacote')+': '+(t.sessoesRealizadas||0)+' de '+(t.sessoesTotal||'?')+' sessões</li>').join('')+'</ul>':'')+'</div>'+
  '<div class="card"><h3>Prontuário: linha do tempo</h3>'+(central?(central.length?'<ul class="bfbs-tempo">'+central.map(x=>'<li><b>'+dBr(x.d)+(x.h?' '+E(x.h):'')+'</b> '+E(x.tit)+(x.det?' <span class="sub">· '+E(x.det)+'</span>':'')+'</li>').join('')+'</ul>':'<p class="sub">Ainda não há registros desta paciente.</p>')+(typeof goPront==='function'?'<button class="lnk" onclick="goPront(\''+pid+'\')">Abrir prontuário completo</button>':''):
  (linha.length?'<ul class="bfbs-tempo">'+linha.map(x=>'<li><b>'+dBr(x.d)+'</b> '+E(x.t)+'</li>').join('')+'</ul>':'<p class="sub">Ainda não há registros desta paciente.</p>'))+'</div></div>';
}

/* ---------- Ações ---------- */
function inserir(c,o){garantir();S[c].push({id:nid(),pacienteId:pidReal(),criadoEm:new Date().toISOString(),registradoPor:quem(),...o});salvar()}
const A={
 paciente(id,aba){if(String(id||'')!==String(B.pid))B.agId='';B.pid=id||'';B.aba=id?(aba||'geral'):'geral';B.linhas=[];B.prefill=null;render()},
 /* Abre a paciente do horário da agenda com o atendimento ligado */
 atender(agId){const a=(S.agendamentos||[]).find(x=>x.id===agId);if(!a||!a.pacienteId)return;B.agId=a.id;B.pid=String(a.pacienteId);B.aba='geral';B.linhas=[];B.prefill=null;
  if(UI.view===TELA)render();else go(TELA,String(a.pacienteId))},
 concluir(){concluirAg(true)},
 ficha(pid,aba){go('paciente',pid);UI.pacTab=aba||'geral';render()},
 aba(k){B.aba=k;render()},
 novaLinha(){B.linhas.push({nome:'',valor:'',unidade:'',refMin:'',refMax:''});render()},
 grupo(){const g=val('exgrupo');CAT.filter(c=>c[2]===g).forEach(c=>{if(!B.linhas.some(l=>l.k===c[0]))B.linhas.push({k:c[0],nome:c[1],valor:'',unidade:c[3],refMin:'',refMax:''})});render()},
 linha(i,k,v){const l=B.linhas[i];if(!l)return;l[k]=v;if(k==='nome'){const c=CAT.find(c=>semAcento(c[1])===semAcento(v));l.k=c?c[0]:'';if(c)l.unidade=c[3]}if(k==='nome')render()},
 tiraLinha(i){B.linhas.splice(i,1);render()},
 limparLinhas(){B.linhas=[];render()},
 async lerPdf(f){if(!f)return;B.lendo=true;render();
  try{const achados=extrair(await textoPdf(f));
   achados.forEach(a=>{const j=B.linhas.findIndex(l=>l.k===a.k);if(j>=0)B.linhas[j]=a;else B.linhas.push(a)});
   /* O arquivo do laudo fica guardado em Exames da ficha, com os outros anexos */
   let anexou=false;try{if(typeof docAdd==='function'){await docAdd(B.pid,{files:[f],value:''},'Exame');anexou=true}}catch(_){}
   toast((achados.length?achados.length+' exames encontrados no PDF. Confira cada valor antes de salvar.':'Não encontrei exames conhecidos neste PDF. Digite os valores.')+(anexou?' O arquivo ficou anexado em Exames da ficha.':''));
  }catch(e){toast('Não foi possível ler este PDF neste aparelho. Digite os valores.')}
  finally{B.lendo=false;render()}},
 salvarExames(){const data=val('exdata')||hoje(),lab=val('exlab');let n=0,erro='';
  B.linhas.forEach(l=>{if(!l.nome||String(l.valor).trim()==='')return;const v=num(l.valor);
   if(v==null&&l.k){erro='O resultado de '+l.nome+' precisa ser um número.';return}
   const e=escalaMil(l.k,v,num(l.refMin),num(l.refMax));
   inserir('bioExames',{data,laboratorio:lab,k:l.k||'',nome:l.nome,valor:e.conv?fmt(e.v,4):String(l.valor).trim(),unidade:l.unidade??(CATK[l.k]?.[3]||''),refMin:e.conv?(e.a==null?'':fmt(e.a,4)):String(l.refMin||'').trim(),refMax:e.conv?(e.b==null?'':fmt(e.b,4)):String(l.refMax||'').trim(),origem:(l.pdf?'pdf':'digitado')+(e.conv?', convertido de mil por microlitro':'')});n++});
  if(erro)return toast(erro);if(!n)return toast('Preencha pelo menos um resultado.');B.linhas=[];toast(n+' resultados salvos.');render()},
 grafExame(k){B.ind='ex:'+k;B.aba='evolucao';render()},
 salvarMetrica(){const peso=num(val('mpeso')),alt=num(val('malt')),cint=num(val('mcint'));
  if(peso!=null&&(peso<2||peso>400))return toast('Confira o peso, em quilos.');if(alt!=null&&(alt<40||alt>250))return toast('Confira a altura, em centímetros.');
  const o={data:val('mdata')||hoje(),peso,altura:alt,cintura:cint,pas:val('mpas'),pad:val('mpad'),glicemia:num(val('mgli')),profissional:val('mprof'),glpProduto:val('gprod'),glpDose:val('gdose'),glpLote:val('glote'),proxima:val('gprox'),glpObs:val('gobs')};
  if(peso==null&&!o.glpProduto&&cint==null&&!o.pas&&o.glicemia==null)return toast('Preencha pelo menos um campo.');
  garantir();if(!Array.isArray(S.avaliacoes))S.avaliacoes=[];
  S.avaliacoes.push({id:nid(),pacienteId:pidReal(),criadoEm:new Date().toISOString(),registradoPor:quem(),origem:'biomedicina',...o,obs:o.glpObs||''});salvar();
  /* A próxima avaliação segue as regras da agenda: dia fechado não recebe
     ninguém, e o horário é o primeiro livre, com preferência pelas nove. */
  let aviso='Registro salvo.';
  if(o.proxima&&Array.isArray(S.agendamentos)){
   if(typeof bfDiaBloqueado==='function'&&bfDiaBloqueado(o.proxima,o.profissional,null))aviso='Registro salvo. A agenda de '+dBr(o.proxima)+' está fechada, então a próxima avaliação não foi marcada.';
   else{const livres=horariosLivres(o.proxima,30,o.profissional,null),hora=livres.includes('09:00')?'09:00':livres[0];
    if(!hora)aviso='Registro salvo. Não há horário livre em '+dBr(o.proxima)+', então a próxima avaliação não foi marcada.';
    else if(confirm('Marcar a próxima avaliação na agenda em '+dBr(o.proxima)+' às '+hora+'?')){S.agendamentos.push({id:nid(),pacienteId:pidReal(),data:o.proxima,hora,duracao:30,profissional:o.profissional||'',procedimento:'Avaliação de acompanhamento',status:'Agendado',obs:''});salvar();aviso='Registro salvo e avaliação marcada às '+hora+'.'}}}
  toast(aviso);render()},
 salvarBio(tipo){if(tipo==='bioimpedancia'){const o={tipo,data:val('bdata')||hoje(),equipamento:val('bequip'),obs:val('bobs')};let algum=false;BIO.forEach(([k])=>{const v=num(val('b'+k));o[k]=v;if(v!=null)algum=true});
   if(!algum)return toast('Preencha pelo menos um valor.');inserir('bioAvaliacoes',o)}
  else{const o={tipo,data:val('rdata')||hoje(),equipamento:val('requip'),parametros:val('rpar'),obs:val('robs')};if(!o.parametros&&!o.obs)return toast('Preencha os parâmetros ou as observações.');inserir('bioAvaliacoes',o)}
  toast('Avaliação salva.');render()},
 recTipo(t){B.rec={tipo:t,itens:[]};render()},
 novoItem(){B.rec.itens.push({produto:'',dose:'',via:B.rec.tipo==='aplicacao'?'Intramuscular':'Oral',frequencia:'',duracao:'',instrucoes:'',composicao:'',forma:'',quantidade:''});render()},
 item(i,k,v){if(B.rec.itens[i])B.rec.itens[i][k]=v},
 tiraItem(i){B.rec.itens.splice(i,1);render()},
 usarModelo(id){const m=(S.bioModelos||[]).find(x=>x.id===id);if(!m)return;B.rec.itens=JSON.parse(JSON.stringify(m.itens||[]));B.rec.farmacia=m.farmacia||'';B.rec.modelo=m.nome;render()},
 salvarModelo(){const itens=B.rec.itens.filter(x=>x.produto);if(!itens.length)return toast('Inclua pelo menos um item com nome.');const nome=prompt('Nome do modelo');if(!nome)return;
  garantir();S.bioModelos.push({id:nid(),tipo:B.rec.tipo,nome:nome.trim().slice(0,80),itens:JSON.parse(JSON.stringify(itens)),farmacia:$i('farm')?.value||'',versao:1,criadoEm:new Date().toISOString(),autor:typeof nomeUsuario==='function'?nomeUsuario():''});salvar();toast('Modelo salvo.');render()},
 salvarReceita(){const itens=B.rec.itens.filter(x=>x.produto);if(!itens.length)return toast('Inclua pelo menos um item com nome.');
  const o={tipo:B.rec.tipo,data:val('rcdata')||hoje(),farmacia:$i('farm')?.value||'',profissional:val('rcprof'),itens:JSON.parse(JSON.stringify(itens)),modelo:B.rec.modelo||''};
  inserir('bioReceitas',o);const id=S.bioReceitas[S.bioReceitas.length-1].id;B.rec={tipo:B.rec.tipo,itens:[]};render();A.imprimir(id)},
 imprimir(id){const r=(S.bioReceitas||[]).find(x=>x.id===id);const p=S.pacientes.find(x=>String(x.id)===String(r?.pacienteId));if(!r||!p)return;
  const reg=(window.BF_PROFISSIONAL_REGISTRO||'');
  const corpoR=(r.itens||[]).map((x,i)=>'<li><b>'+E(x.produto)+'</b>'+(x.composicao?'<div>'+E(x.composicao).replace(/\n/g,'<br>')+'</div>':'')+'<div>'+E([x.forma,x.quantidade,x.dose,x.via,x.frequencia,x.duracao].filter(Boolean).join(' · '))+'</div>'+(x.instrucoes?'<div><i>'+E(x.instrucoes)+'</i></div>':'')+'</li>').join('');
  const w=window.open('','_blank');if(!w)return toast('Permita a abertura de janelas para imprimir.');
  w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Receita</title><style>body{font:14px/1.6 Georgia,serif;color:#1c2033;max-width:720px;margin:40px auto;padding:0 24px}h1{font:600 20px system-ui;margin:0}h2{font:600 15px system-ui;margin:28px 0 8px;letter-spacing:.04em;text-transform:uppercase;color:#5a4cfb}.cab{border-bottom:2px solid #5a4cfb;padding-bottom:12px}ol li{margin:0 0 14px}.ass{margin-top:70px;text-align:center}.ass div{border-top:1px solid #333;width:300px;margin:0 auto;padding-top:6px}small{color:#666}</style></head><body>'+
   '<div class="cab"><h1>'+E(S.config.clinica)+'</h1><small>'+E(dBr(r.data))+'</small></div><p><b>Paciente:</b> '+E(p.nome)+(p.cpf?' · CPF '+E(p.cpf):'')+'</p>'+
   '<h2>'+(r.tipo==='manipulados'?'Receita de manipulados':'Receita de suplementos')+'</h2><ol>'+corpoR+'</ol>'+(r.farmacia?'<p><b>Farmácia:</b> '+E(r.farmacia)+'</p>':'')+
   '<div class="ass"><div>'+E(r.profissional||'')+(reg?'<br><small>'+E(reg)+'</small>':'')+'</div></div><script>window.onload=()=>window.print()<\/script></body></html>');w.document.close()},
 levarAplicacao(){const x=B.rec.itens[0];if(!x||!x.produto)return toast('Inclua o item da aplicação.');const pr=(S.produtos||[]).find(p=>semAcento(p.nome)===semAcento(x.produto));
  B.prefill={procedimento:B.rec.modelo||('Aplicação de '+x.produto),produto:pr?'':x.produto,produtoId:pr?.id||'',dose:x.dose,via:x.via};B.aba='aplicacoes';render()},
 lotes(pid){const dl=document.getElementById('bfbs-lotes');if(!dl)return;const ls=lotesDe(pid).filter(l=>l.qtd>0);dl.innerHTML=ls.map(l=>'<option value="'+E(l.lote)+'">'+E((l.validade?'validade '+dBr(l.validade)+', ':'')+'saldo '+fmt(l.qtd,2))+'</option>').join('');
  if(ls.length===1){$i('alote').value=ls[0].lote;if(ls[0].validade)$i('aval').value=ls[0].validade}},
 local(l,la){if(l)B.local=l;if(la)B.lado=la;const c=document.querySelector('.bfbs-corpocard svg');if(c){const L=doPac('bioAplicacoes').sort((a,b)=>String(b.data).localeCompare(a.data));c.outerHTML=corpo(L.slice(0,20))}},
 salvarAplicacao(){const pid=val('aprod'),pr=(S.produtos||[]).find(p=>String(p.id)===pid);const produto=pr?pr.nome:val('anome');
  const data=val('adata')||hoje(),validade=val('aval'),lote=val('alote');
  if(!produto&&!val('aproc'))return toast('Informe o procedimento ou o produto.');
  if(validade&&validade<data)return toast('Este lote venceu em '+dBr(validade)+'. Registro recusado.');
  const lt=pr&&lote?lotesDe(pr.id).find(l=>l.lote===lote):null;if(lt?.validade&&lt.validade<data)return toast('Este lote venceu em '+dBr(lt.validade)+'. Registro recusado.');
  const baixa=num(val('abaixa'));if(baixa!=null&&(baixa<=0||!pr))return toast(pr?'A quantidade para baixar precisa ser maior que zero.':'Para baixar do estoque, escolha um produto do estoque.');
  const id=nid();const ag=agAtual();
  const termo=(S.termos||[]).filter(t=>String(t.pacienteId)===String(B.pid)&&t.tipo==='consentimento'&&t.assinatura).sort((a,b)=>String(b.data).localeCompare(a.data))[0];
  inserir('bioAplicacoes',{id,data,procedimento:val('aproc'),produtoId:pr?.id||'',produto,lote,validade:validade||lt?.validade||'',dose:val('adose'),via:val('avia'),local:B.local,lado:B.lado,profissional:val('aprof'),obs:val('aobs'),baixa:baixa||0,agendamentoId:ag?.id||'',termoId:termo?.id||''});
  if(baixa&&pr){S.movEstoque.push({id:nid(),produtoId:pr.id,data,qtd:-baixa,tipo:'Consumo',motivo:'Usei no atendimento',lote,validade:validade||lt?.validade||'',clienteId:pidReal(),obs:'Aplicação registrada em Biomedicina',aplicacaoId:id,profissional:val('aprof')});salvar()}
  B.prefill=null;toast('Aplicação registrada'+(baixa?' e estoque baixado.':'.')+(termo?'':' Atenção: não há termo de consentimento assinado.'));render();
  if(ag&&!atendido(ag))setTimeout(()=>concluirAg(true),60)},
 estornar(id){const a=(S.bioAplicacoes||[]).find(x=>x.id===id);if(!a)return;if(!confirm('Excluir esta aplicação?'+(a.baixa?' A baixa de estoque volta para o saldo.':'')))return;
  S.bioAplicacoes=S.bioAplicacoes.filter(x=>x.id!==id);
  if(a.baixa&&a.produtoId)S.movEstoque.push({id:nid(),produtoId:a.produtoId,data:hoje(),qtd:+a.baixa,tipo:'Estorno',lote:a.lote||'',clienteId:a.pacienteId,obs:'Estorno de aplicação excluída',aplicacaoId:id});
  salvar();render()},
 excluir(c,id){if(!confirm('Excluir este registro?'))return;S[c]=(S[c]||[]).filter(x=>x.id!==id);salvar();render()},
 ind(v){B.ind=v;render()},periodo(v){B.periodo=+v;render()}
};
window.BFBS=A;
window.BFBS_CATALOGO=Object.freeze({CAT,faixa,classe,extrair,refDe});

const css='<style>'+
'.bfbs{max-width:1280px}.bfbs .bfbs-fino{font-weight:400;color:var(--mut);font-size:.8em;margin-left:6px}'+
'.bfbs-pac{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut);min-width:min(320px,100%)}.bfbs-pac select{min-height:44px;font-size:15px;border:1px solid var(--line);border-radius:10px;padding:8px 12px;background:#fff}'+
'.bfbs .card{margin-bottom:16px}.bfbs .card + .card{margin-top:0}.bfbs-ficha{display:flex;flex-wrap:wrap;gap:16px;align-items:center}.bfbs-fid{flex:1;min-width:200px}.bfbs-fid b{display:block;font-size:18px;font-weight:650}.bfbs-fid small{color:var(--mut)}'+
'.bfbs-chips{display:flex;flex-wrap:wrap;gap:10px;flex:2;min-width:0}.bfbs-chips span{background:var(--acc-soft);border-radius:10px;padding:8px 12px;font-size:13px;min-width:150px;flex:1}.bfbs-chips small{display:block;color:var(--mut);font-size:11px}'+
'.bfbs-acoes{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.bfbs-tabs{border-radius:12px 12px 0 0;margin-bottom:16px;border:1px solid var(--line)}'+
'.bfbs .fgrid label{color:var(--mut)}.bfbs .fgrid input,.bfbs .fgrid select,.bfbs .fgrid textarea,.bfbs .inp{min-height:42px;border-radius:9px}.bfbs-g3{grid-template-columns:repeat(3,minmax(0,1fr))}.bfbs-g4{grid-template-columns:repeat(4,minmax(0,1fr))}'+
'.bfbs-tabexame .inp{width:100%;min-width:90px}.bfbs-ref{display:flex;gap:6px}.bfbs-ref .inp{width:80px;min-width:0}.bfbs-fonte{display:block;color:var(--mut);font-size:11px;margin-top:2px}'+
'.bfbs-aviso{margin-top:14px;font-size:12.5px}.bfbs-fs{border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:14px 0}.bfbs-fs legend{padding:0 6px;font-weight:600;font-size:13px}'+
'.bfbs-graf{width:100%;height:auto;max-height:280px}.bfbs-item{border:1px solid var(--line);border-radius:12px;padding:12px;margin:12px 0}.bfbs-reg{border-bottom:1px solid var(--line);padding:10px 0}.bfbs-reg p{margin:6px 0}'+
'.bfbs-apl{grid-template-columns:minmax(0,2fr) minmax(0,1fr)}.bfbs-corpo{width:100%;max-width:220px;display:block;margin:0 auto}.bfbs-silh>*{fill:#e9ebf5;stroke:#cfd3e6}.bfbs-pt.hist{fill:color-mix(in srgb,var(--acc) 35%,#fff)}.bfbs-pt.sel{fill:var(--acc);stroke:#fff;stroke-width:2}'+
'.bfbs-atalhos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.bfbs-atalho{border:1px solid var(--line);background:#fff;border-radius:10px;padding:12px;text-align:left;cursor:pointer;font:inherit;min-height:44px;color:var(--ink)}.bfbs-atalho:hover{border-color:var(--acc);color:var(--acc)}'+
'.bfbs-tempo{list-style:none;margin:0;padding:0}.bfbs-tempo li{position:relative;padding:0 0 10px 18px;font-size:13px}.bfbs-tempo li:before{content:"";position:absolute;left:3px;top:6px;width:8px;height:8px;border-radius:50%;background:var(--acc)}.bfbs-lista{margin:0;padding-left:18px}'+
'@media(max-width:900px){.bfbs-g4{grid-template-columns:repeat(2,minmax(0,1fr))}.bfbs-g3{grid-template-columns:minmax(0,1fr)}.bfbs-apl{grid-template-columns:minmax(0,1fr)}}'+
'@media(max-width:560px){.bfbs-g4,.bfbs .fgrid{grid-template-columns:minmax(0,1fr)}.bfbs .fgrid input,.bfbs .fgrid select,.bfbs .fgrid textarea,.bfbs .inp,.bfbs-pac select{min-height:46px;font-size:16px}.bfbs-atalhos{grid-template-columns:minmax(0,1fr)}.bfbs-ficha .bfbs-acoes{width:100%}.bfbs-chips{flex-basis:100%}.bfbs-chips span{min-width:0;flex-basis:100%}}'+
'.bfbs-status{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 14px}.bfbs-status .badge{white-space:normal}.bfbs-atend{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:-4px 0 16px}'+
'</style>';

/* ---------- Ligações com o resto do sistema (1.71.0) ---------- */
/* Prontuário central: os registros desta área entram na linha do tempo da
   ficha. O clique leva para a aba certa aqui. */
if(typeof prontEventos==='function'){
 try{if(typeof PT_CAT==='object'&&!PT_CAT.bio)PT_CAT.bio={l:'Biomedicina',cor:'#0f766e',g:'clinico'}}catch(_){}
 const antesPront=prontEventos;
 prontEventos=function(p){const E0=antesPront(p);
  try{const ok=x=>x.pacienteId===p.id||String(x.pacienteId)===String(p.id);const d=x=>String(x||'').slice(0,10);
   const add=(data,cat,tit,det,aba)=>{if(/^\d{4}-\d\d-\d\d$/.test(d(data)))E0.push({d:d(data),h:'',cat,tit,det:String(det||''),aba:'biosaude-'+aba})};
   const porDia=new Map();(S.bioExames||[]).filter(ok).forEach(r=>{const k=d(r.data);const l=porDia.get(k)||[];l.push(r);porDia.set(k,l)});
   porDia.forEach((rs,dia)=>{const fora=rs.filter(r=>['acima','abaixo'].includes(classe(r,p))).length;add(dia,'bio','Resultados de exames lançados',rs.length+(rs.length===1?' resultado':' resultados')+(fora?', '+fora+' fora da referência':'')+(rs[0].laboratorio?' · '+rs[0].laboratorio:''),'exames')});
   (S.bioAplicacoes||[]).filter(ok).forEach(a=>add(a.data,'bio','Aplicação: '+(a.procedimento||a.produto||''),[a.produto,a.lote?'lote '+a.lote:'',a.dose,(LOCAIS[a.local]||'')+(a.lado?', '+(LADOS[a.lado]||a.lado):''),a.profissional].filter(Boolean).join(' · '),'aplicacoes'));
   (S.bioReceitas||[]).filter(ok).forEach(r=>add(r.data,'bio','Receita de '+(r.tipo==='manipulados'?'manipulados':'suplementos'),(r.itens||[]).map(x=>x.produto).join(', '),'receitas'));
   (S.bioAvaliacoes||[]).filter(ok).forEach(a=>add(a.data,'bio',a.tipo==='bioimpedancia'?'Bioimpedância':'Biorressonância',a.equipamento||'',a.tipo));
   (S.bioMetricas||[]).filter(ok).forEach(m=>add(m.data,'bio','Peso e acompanhamento',[m.peso?fmt(m.peso,1)+' kg':'',m.glpProduto].filter(Boolean).join(' · '),'metricas'));
   (S.avaliacoes||[]).filter(x=>ok(x)&&x.origem==='biomedicina').forEach(m=>add(m.data,'bio','Peso e acompanhamento',[m.peso?fmt(m.peso,1)+' kg':'',m.glpProduto,m.glpDose].filter(Boolean).join(' · '),'metricas'));
  }catch(_){}
  return E0.sort((a,b)=>(b.d+b.h).localeCompare(a.d+a.h))};
}
/* Ficha da paciente: aba "Saúde integrada" na Biomedicina */
if(typeof abasClienteTodas==='function'){
 const antesAbas=abasClienteTodas;
 abasClienteTodas=function(){const L=antesAbas.apply(this,arguments);
  try{if(Array.isArray(L)&&cabe()&&pode('clinico')&&!L.some(x=>x[0]==='biosaude')){const i=L.findIndex(x=>x[0]==='prontuario');const c=[...L];c.splice(i>=0?i+1:1,0,['biosaude','Saúde integrada']);
   /* Peso e medidas gravados aqui aparecem na aba Avaliação, que a biomedicina não tinha */
   if(!c.some(x=>x[0]==='avaliacao')){const j=c.findIndex(x=>x[0]==='evolucao');c.splice(j>=0?j:c.length,0,['avaliacao','Avaliação'])}return c}}catch(_){}
  return L};
}
/* Agenda: o horário abre o atendimento aqui, ligado ao financeiro e ao pacote */
if(typeof agModal==='function'){
 const antesAg=agModal;
 agModal=function(id){const r=antesAg.apply(this,arguments);
  try{const a=(S.agendamentos||[]).find(x=>x.id===id);const m=document.querySelector('#modalRoot .mact');
   if(a&&a.pacienteId&&m&&cabe()&&pode('clinico')&&!m.querySelector('[data-bfbs]')){const b=document.createElement('button');b.type='button';b.className='btn';b.dataset.bfbs='1';
    b.textContent=atendido(a)?'Ver na Biomedicina':'Atender na Biomedicina';b.onclick=()=>{closeModal();A.atender(id)};m.prepend(b)}}catch(_){}
  return r};
}

if(typeof menuItens==='function'&&typeof render==='function'){
 const antesMenu=menuItens;
 menuItens=function(){const l=antesMenu();if(!Array.isArray(l)||!cabe()||l.some(x=>x[0]===TELA))return l;const novo=[...l,[TELA,'Biomedicina','user']];return typeof menuOrdem==='function'?menuOrdem(novo):novo};
 const antesRender=render;
 render=function(){
  if(!UI.auth&&['biomedicina','odontologia'].includes(S.config?.segmento))provisionar();
  /* Aba "Saúde integrada" da ficha e cliques do prontuário trazem para cá */
  if(UI.view==='paciente'&&/^biosaude/.test(String(UI.pacTab||''))){const aba=String(UI.pacTab).split('-')[1]||'geral';UI.pacTab='geral';
   if(cabe()&&pode('clinico')){const pid=UI.param;if(String(pid)!==String(B.pid))B.agId='';B.pid=String(pid);B.aba=aba;B.linhas=[];B.prefill=null;return go(TELA,String(pid))}}
  if(UI.view!==TELA)return antesRender();
  if(!cabe()){if(!UI.auth)UI.view='agenda';return antesRender()}
  if(UI.param!=null&&UI.param!==''){if(String(UI.param)!==String(B.pid)){B.pid=String(UI.param);B.aba='geral';B.agId=''}UI.param=null}
  document.getElementById('app').innerHTML=shell(css+tela());
  if(typeof fonteAplicar==='function')fonteAplicar();
 };
}
})();
