/* OS 001: monta um aplicativo por segmento em segmentos/<nome>/.
   Uso unico por segmento: depois de aceito, cada pacote evolui sozinho. Por isso
   ele se recusa a escrever por cima de um pacote que ja existe, salvo --refazer.
   node scripts/separar-segmentos.mjs [raiz] [destino] [--refazer] */
import fs from 'node:fs';import path from 'node:path';
const arg=process.argv.slice(2).filter(a=>!a.startsWith('--')),refazer=process.argv.includes('--refazer');
const raiz=path.resolve(arg[0]||'.'),destino=path.resolve(arg[1]||path.join(raiz,'segmentos'));
const ler=f=>fs.readFileSync(path.join(raiz,f),'utf8');
/* Fora daqui, nada e dividido entre os segmentos. */
export const COMPARTILHADO=['bf-assinante-135.js','bf-assinante-138.js','bf-cobranca-138.js','bf-contrato-153.js','bf-blackpay-integrated.js','bf-assinante-135.css','bf-assinante-138.css'];
const PES=['bf-pes-141.js','bf-pe-malha.js','bf-pe-vistas.js','bf-pes3d-141.js'],ODONTO=['bf-odontomapa-149.js'];
const BIO=['bf-estetmapa-1520.js','bf-registro-facial-1520.js','bf-biosaude-170.js','bf-ciencia-facial-149.js','bf-atendimento-bio-1519.js','bf-foto-clinica-149.js'];
const INTEGRADA=['acesso','caixa','prontuario','repasse','aluguel','nuvem','pacotes'].map(n=>`bf-integrada-${n}-174.js`);
const COMBOS=['bf-combos-174.js'];
const RECEITA=['bf-receituario.js'],VISUAL=['bf-visual-clinico-150.js'],BARBA=['bf-barbearia-129.js'];
const EXCLUSIVOS=[...PES,...ODONTO,...BIO,...INTEGRADA,...RECEITA,...VISUAL,...BARBA,...COMBOS];
export const PACOTES={
 podologia:{pasta:'podologia',nome:'Podologia',tem:[...PES,...RECEITA],pastas:['pes']},
 estetica:{pasta:'estetica',nome:'Estética',tem:[],pastas:[]},
 beleza:{pasta:'clinica-integrada',nome:'Clínica Integrada',tem:[...INTEGRADA,...BARBA,...COMBOS],pastas:[]},
 odontologia:{pasta:'odontologia',nome:'Odontologia',tem:[...ODONTO,...RECEITA,...VISUAL],pastas:[],modelos:/^(denticao-.*\.glb|LICENCAS\.md|manifesto\.json)$/},
 biomedicina:{pasta:'biomedicina',nome:'Biomedicina',tem:[...BIO,...RECEITA,...VISUAL],pastas:['estetmapa'],modelos:/^(?!denticao-)/},
 barbearia:{pasta:'barbearia',nome:'Barbearia',tem:[...BARBA,...COMBOS],pastas:[]}};
function troca(t,antes,depois,vezes=1){const n=t.split(antes).length-1;if(n!==vezes)throw Error(`esperava ${vezes} e achei ${n}: ${antes.slice(0,90)}`);return t.split(antes).join(depois)}
function copiaPasta(de,para,filtro){for(const e of fs.readdirSync(de,{withFileTypes:true})){const a=path.join(de,e.name),b=path.join(para,e.name);if(e.isDirectory())copiaPasta(a,b);else if(!filtro||filtro.test(e.name)){fs.mkdirSync(para,{recursive:true});fs.copyFileSync(a,b)}}}
const doBloco=(t,ini,fim)=>{const a=t.indexOf(ini),b=t.indexOf(fim,a);if(a<0||b<0)throw Error('bloco ausente: '+ini);return t.slice(a,b+fim.length)};
const versao=JSON.parse(ler('versao.json')),V=versao.versao,pub='https://raw.githubusercontent.com/TheIgor12/blacksolutions/main/';
const index=ler('index.html'),clinico=ler('bf-clinical.js'),sw=ler('sw.js');
const nota=doBloco(ler('bf-receituario.js'),'window.bfNfseWhatsApp=async','}catch(e){fail(e)}\n};');
const prov=doBloco(ler('bf-biosaude-170.js'),"let provisao='';",'window.bfProvisionarProfissional=provisionar;');
const linhasSeg=index.match(/^ (podologia|estetica|beleza|barbearia):\{nome:.*$/gm),clinSeg=clinico.match(/^SEGMENTOS\.(odontologia|biomedicina)=\{.*\};$/gm);
if(linhasSeg?.length!==4||clinSeg?.length!==2)throw Error('lista de segmentos mudou');
const definicao=k=>(linhasSeg.find(l=>l.trim().startsWith(k+':'))||clinSeg.find(l=>l.startsWith('SEGMENTOS.'+k+'=')).replace(/^SEGMENTOS\.(\w+)=(.*);$/,' $1:$2')).replace(/,\s*$/,'');
fs.mkdirSync(path.join(destino,'compartilhado'),{recursive:true});
for(const f of COMPARTILHADO)fs.copyFileSync(path.join(raiz,f),path.join(destino,'compartilhado',f));
for(const [seg,p] of Object.entries(PACOTES)){
 const dir=path.join(destino,p.pasta);if(fs.existsSync(path.join(dir,'index.html'))&&!refazer){console.log(p.pasta+' ja existe, mantido');continue}
 fs.mkdirSync(dir,{recursive:true});
 const fora=f=>COMPARTILHADO.includes(f)||(EXCLUSIVOS.includes(f)&&!p.tem.includes(f));
 let h=index;
 h=troca(h,linhasSeg.join('\n'),definicao(seg));
 /* O pacote so conhece o proprio segmento. Conta de outro ramo vai para o aplicativo dela. */
 h=troca(h,'<title>BlackFlow</title>',`<title>BlackFlow ${p.nome}</title>
<script>/* OS 001: este aplicativo atende um segmento so. */
const SEG_PACOTE='${seg}',SEG_NOMES=${JSON.stringify(Object.fromEntries(Object.entries(PACOTES).map(([k,x])=>[k,x.nome])))};
/* Devolve true e troca de aplicativo quando a conta e de outro segmento. */
function segForaDoPacote(k){if(!k||k===SEG_PACOTE||!Object.hasOwn(SEG_PASTAS,k))return false;location.replace('../'+SEG_PASTAS[k]+'/');return true}
/* So o acesso mestre troca o segmento. O servidor confere de novo. */
function segCardsMestre(){return '<div class="grid g3">'+Object.entries(SEG_NOMES).map(([k,n])=>'<button type="button" class="tile" data-seg-ir="'+k+'" onclick="segMestreIr(\\''+k+'\\')"><b>'+esc(n)+'</b><p>'+(k===SEG_PACOTE?'Aberto agora':'Abrir este segmento')+'</p></button>').join('')+'</div>'}
async function segMestreIr(k){
 if(k===SEG_PACOTE){closeModal();return}
 if(!NV.mestre||!NV.ativa||!NV.sb||!NV.clinicaId||NV.offline||!Object.hasOwn(SEG_PASTAS,k))return;
 try{await enviar()}catch(_){}
 try{const r=await NV.sb.rpc('bs_segmento_trocar',{p_clinica:NV.clinicaId,p_segmento:k});if(r.error){toast(traduz(r.error));return}}catch(e){toast('Não foi possível trocar o segmento. Tente de novo.');return}
 closeModal();segForaDoPacote(k)}</script>`);
 h=troca(h,"const SEG_AQUI='',","const SEG_AQUI='"+p.pasta+"',");
 h=troca(h,"voltar ao ramo anterior pelo mesmo caminho.</p>\n ${segCards('escolherSegmento')}","voltar ao ramo anterior pelo mesmo caminho.</p>\n ${segCardsMestre()}");
 h=troca(h,"const segK=()=>SEGMENTOS[S.config.segmento]?S.config.segmento:'podologia';","const segK=()=>SEG_PACOTE;");
 h=troca(h,"const cl=esc_.clinicas||{};NV.plano=","const cl=esc_.clinicas||{};if(segForaDoPacote(cl.segmento))return;NV.plano=");
 h=troca(h,"if(!c.error&&c.data){if(SEGMENTOS[c.data.segmento])","if(!c.error&&c.data){if(segForaDoPacote(c.data.segmento))return;if(SEGMENTOS[c.data.segmento])");
 h=troca(h,"await carregarCache();NV.segmento=SEGMENTOS[u.segmento]","await carregarCache();if(segForaDoPacote(u.segmento))return;NV.segmento=SEGMENTOS[u.segmento]");
 h=troca(h,"comarca:'',segmento:'',taxas","comarca:'',segmento:SEG_PACOTE,taxas");
 /* A busca do alto so oferece o que existe no menu deste segmento. */
 h=troca(h,"const fs=azPor(FUNCS.filter(([l,k])=>norm(l).includes(n)&&planoLibera(k)),","const noMenu=new Set(['config','novoPaciente',...menuItens().map(x=>x[0])]),fs=azPor(FUNCS.filter(([l,k])=>norm(l).includes(n)&&planoLibera(k)&&noMenu.has(k.replace(/^fin:.*/,'financeiro').replace(/^rel:.*/,'relatorios'))),");
 /* Versao, cache e novidades proprios. */
 h=troca(h,pub+'versao.json',pub+'segmentos/'+p.pasta+'/versao.json');
 h=troca(h,"'bfNovidade'",`'bfNovidade:${p.pasta}'`,2);h=troca(h,"'bfAtu'",`'bfAtu:${p.pasta}'`,2);
 const extra=!p.tem.includes('bf-receituario.js')||seg==='odontologia';
 const proprios=[];
 h=h.replace(/<(script|link)\b[^>]*(?:src|href)="(?:\.\/)?(bf-[^"?]+)(\?v=[^"]*)?"[^>]*>(?:<\/script>)?/g,(m,_,f)=>{
  if(COMPARTILHADO.includes(f))return m.replace(new RegExp('(?:\\./)?'+f.replace(/\./g,'\\.')),'../compartilhado/'+f);
  if(fora(f))return '';proprios.push(f);
  return m+(extra&&f==='bf-fiscal-advanced.js'?`\n<script src="./bf-complemento-${p.pasta}.js?v=${V}"></script>`:'')});
 /* As folhas de estilo entram por um script, nao por marcacao. */
 h=h.replace(/"(?:\.\/)?(bf-[\w-]+\.css)(\?v=[^"]*)"/g,(m,f,v)=>{if(COMPARTILHADO.includes(f))return '"../compartilhado/'+f+v+'"';if(!proprios.includes(f))proprios.push(f);return m});
 for(const f of proprios){let t=ler(f);if(f==='bf-clinical.js')for(const l of clinSeg)t=troca(t,l+'\n','');fs.writeFileSync(path.join(dir,f),t)}
 if(extra){const partes=[];
  if(!p.tem.includes('bf-receituario.js'))partes.push("const cid=()=>NV.clinicaId,person=id=>(S.pacientes||[]).find(p=>String(p.id)===String(id)),fail=e=>toast('Não foi possível concluir: '+String(e&&e.message||e).slice(0,190));\n"+nota);
  if(seg==='odontologia')partes.push(prov+"\nconst antes=render;render=function(){if(!UI.auth)provisionar();return antes.apply(this,arguments)};");
  fs.writeFileSync(path.join(dir,`bf-complemento-${p.pasta}.js`),`/* BlackFlow ${p.nome}: funcoes proprias que antes moravam no arquivo de outro segmento. */\n(function(){\n'use strict';\n${partes.join('\n')}\n})();\n`);proprios.push(`bf-complemento-${p.pasta}.js`)}
 fs.writeFileSync(path.join(dir,'index.html'),h);
 let w=troca(sw,"const CACHE='blackflow-v747-clinica-integrada';",`const PREFIXO='bfseg-${p.pasta}-';\nconst CACHE=PREFIXO+'v${V}';`);
 w=troca(w,"k.startsWith('blackflow-v')","k.startsWith(PREFIXO)");
 const base=[...w.matchAll(/'([^'\n]+)'/g)].map(m=>m[1]).filter(x=>/^(\.\/|index\.html|vendor\/|manifest|icone-|pes\/)/.test(x)&&!/\?v=/.test(x)&&(x!=='pes/modelo-anatomico-1.json')&&(p.pastas.includes('pes')||!x.startsWith('pes/')));
 const lista=[...new Set(base),...proprios.map(f=>`${f}?v=${V}`),...COMPARTILHADO.map(f=>`../compartilhado/${f}?v=${V}`)];
 w=w.replace(/const BASE=\[[\s\S]*?\];/,'const BASE='+JSON.stringify(lista,null,1)+';');
 fs.writeFileSync(path.join(dir,'sw.js'),w);
 const man=JSON.parse(ler('manifest.webmanifest'));man.name='BlackFlow '+p.nome;man.short_name=p.nome;man.description=`BlackFlow para ${p.nome}.`;
 fs.writeFileSync(path.join(dir,'manifest.webmanifest'),JSON.stringify(man,null,2)+'\n');
 fs.writeFileSync(path.join(dir,'versao.json'),JSON.stringify({versao:V,data:versao.data,segmento:seg,novidades:`BlackFlow ${p.nome} em aplicativo próprio.`})+'\n');
 for(const f of fs.readdirSync(raiz).filter(f=>/^icone-.*\.png$/.test(f)))fs.copyFileSync(path.join(raiz,f),path.join(dir,f));
 copiaPasta(path.join(raiz,'vendor'),path.join(dir,'vendor'));copiaPasta(path.join(raiz,'ditado'),path.join(dir,'ditado'));
 for(const d of p.pastas)copiaPasta(path.join(raiz,d),path.join(dir,d));
 if(p.modelos)copiaPasta(path.join(raiz,'modelos-clinicos'),path.join(dir,'modelos-clinicos'),p.modelos);
 const imgs=new Set();for(const f of ['index.html',...proprios]){for(const m of fs.readFileSync(path.join(dir,f),'utf8').matchAll(/(?<!\/)img\/[\w.-]+/g))imgs.add(m[0])}
 for(const i of imgs)if(fs.existsSync(path.join(raiz,i))){fs.mkdirSync(path.join(dir,'img'),{recursive:true});fs.copyFileSync(path.join(raiz,i),path.join(dir,i))}
 console.log(p.pasta+': '+proprios.length+' modulos proprios');
}
