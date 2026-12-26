/* OS 022, item 6: ensaio com um acesso de cada tipo, nos seis segmentos.
   Uma clinica ficticia por segmento, com proprietaria, profissional e recepcao.
   Cada uma entra no aplicativo de verdade e fala com um banco Postgres de
   verdade, com as mesmas regras de acesso do banco em uso. Confere agenda,
   prontuario, comanda e lembrete. Na Clinica Integrada entra tambem uma
   profissional sem nome ligado ao acesso.
   Para ensaiar outra versao: BF_RAIZ=<pasta> node scripts/test-ensaio-por-acesso.mjs
   A 1.74.5 tem de reprovar: alerta de alergia e pacote da colega. */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
const RAIZ=path.resolve(process.env.BF_RAIZ||fileURLToPath(new URL('..',import.meta.url)));
const de=async n=>{try{return await import(n)}catch{return createRequire(process.env.PW_BASE)(n)}};
const pw=await de('playwright'),{PGlite}=await de('@electric-sql/pglite');
const NUVEM='https://blszdbjpxgtloblxlusr.supabase.co',C='00000000-0000-4000-8000-0000000000c1',u=n=>'00000000-0000-4000-8000-00000000000'+n;
const PASTAS={podologia:'podologia',estetica:'estetica','clinica-integrada':'beleza',odontologia:'odontologia',biomedicina:'biomedicina',barbearia:'barbearia'};
const TIPOS={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',webmanifest:'application/json',webp:'image/webp',png:'image/png'};
const GENTE={dona:[1,'admin'],profissional:[2,'usuario'],recepcao:[3,'usuario'],'sem nome':[4,'usuario']};
const email=q=>q.replace(' ','')+'@exemplo.invalid',DIA=new Date(Date.now()-3*36e5).toISOString().slice(0,10);
const versao=JSON.parse(fs.readFileSync(path.join(RAIZ,'versao.json'))).versao;

async function banco(seg){
 const db=new PGlite();
 await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;create schema bf_guard;create schema storage;
 grant usage on schema auth,bf_guard,storage to authenticated;
 create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('x.u',true),'')::uuid$$;
 create table public.clinicas(id uuid primary key,nome text,segmento text);
 create table public.membros(clinica_id uuid,user_id uuid,papel text);
 create sequence public.s;
 create table public.registros(clinica_id uuid,colecao text,id text,dados jsonb,excluido boolean default false,seq bigint,atualizado_por uuid,primary key(clinica_id,colecao,id));
 create function public.numera() returns trigger language plpgsql security definer as $$begin new.seq:=nextval('public.s');return new;end$$;
 create trigger z_numera before insert or update on public.registros for each row execute function public.numera();
 create table storage.objects(bucket_id text,name text,owner_id text);
 create function public.clinica_liberada(c uuid) returns boolean language sql as 'select true';
 create function public.minhas_clinicas() returns setof uuid language sql stable security definer as 'select clinica_id from public.membros where user_id=auth.uid()';
 create function public.bf_e_admin(c uuid) returns boolean language sql stable security definer as $$select exists(select 1 from public.membros where clinica_id=c and user_id=auth.uid() and papel='admin')$$;
 create function bf_guard.perfil_clinico(c uuid) returns boolean language sql stable security definer set search_path to '' as $$
  select exists(select 1 from public.membros m join auth.users a on a.id=m.user_id where m.user_id=(select auth.uid()) and m.clinica_id=c and (m.papel='admin' or exists(
   select 1 from public.registros g cross join lateral jsonb_array_elements(g.dados->'perfis') p(j) where g.clinica_id=c and g.colecao='config' and g.id='config'
    and p.j->>'id'=case when jsonb_typeof(g.dados->'acessos'->lower(a.email))='object' then g.dados->'acessos'->lower(a.email)->>'perfil' else g.dados->'acessos'->>lower(a.email) end
    and p.j->'extras'->'clinico'='true'::jsonb)))$$;
 create function bf_guard.colecao_clinica(k text) returns boolean language sql immutable as $$select k in ('anamneses','evolucoes','documentos','avaliacoes','fotos','termos','fichas','pesMapas','receitasDocs')$$;
 create function bf_guard.cadastros_agenda_para(c uuid,k bigint) returns table(colecao text,id text,dados jsonb,excluido boolean,seq bigint) language sql stable security definer set search_path to '' as $$
  select r.colecao,r.id,jsonb_build_object('id',r.id,'nome',r.dados->'nome','celular',r.dados->'celular','ativo',true),r.excluido,r.seq from public.registros r
  where r.clinica_id=c and r.colecao='pacientes' and r.seq>k and c in (select public.minhas_clinicas()) and not bf_guard.perfil_clinico(c)$$;
 create function public.bf_equipe_registros(p_clinica uuid,p_cursor bigint) returns table(colecao text,id text,dados jsonb,excluido boolean,seq bigint) language sql stable set search_path to '' as $$
  select v.* from ((select r.colecao,r.id,r.dados,r.excluido,r.seq from public.registros r where r.clinica_id=p_clinica and r.seq>p_cursor order by r.seq limit 250)
   union all select * from bf_guard.cadastros_agenda_para(p_clinica,p_cursor)) v order by v.seq limit 250$$;
 alter table public.registros enable row level security;alter table storage.objects enable row level security;grant select,insert,update on public.registros to authenticated;
 create policy ler on public.registros for select to authenticated using (clinica_id in (select public.minhas_clinicas()));
 create policy ins on public.registros for insert to authenticated with check (clinica_id in (select public.minhas_clinicas()));
 create policy alt on public.registros for update to authenticated using (clinica_id in (select public.minhas_clinicas()));
 create policy cad on public.registros as restrictive for all to authenticated using (colecao<>'pacientes' or bf_guard.perfil_clinico(clinica_id));
 create policy cli on public.registros as restrictive for all to authenticated using (not bf_guard.colecao_clinica(colecao) or bf_guard.perfil_clinico(clinica_id));
 create policy cfi on public.registros as restrictive for insert to authenticated with check (colecao<>'config' or public.bf_e_admin(clinica_id));
 create policy cfu on public.registros as restrictive for update to authenticated using (colecao<>'config' or public.bf_e_admin(clinica_id));`);
 for(const f of ['bf_integrada_perfil_174.sql','bf_integrada_clinico_1745.sql','bf_integrada_pacotes_1747.sql']){const c=path.join(RAIZ,'sql',f);if(fs.existsSync(c))await db.exec(fs.readFileSync(c,'utf8'))}
 await db.query('insert into clinicas values($1,$2,$3)',[C,'Clinica Ficticia',seg]);
 for(const [q,[n,p]] of Object.entries(GENTE)){await db.query('insert into auth.users values($1,$2)',[u(n),email(q)]);await db.query('insert into membros values($1,$2,$3)',[C,u(n),p])}
 const poe=(c,i,d)=>db.query('insert into registros(clinica_id,colecao,id,dados) values($1,$2,$3,$4)',[C,c,i,JSON.stringify({id:i,...d})]);
 const tela=['agenda','pacientes','confirmacao','comandas'];
 await db.query("insert into registros(clinica_id,colecao,id,dados) values($1,'config','config',$2)",[C,JSON.stringify({clinica:'Clinica Ficticia',segmento:seg,plano:'completo',modeloEquipe:'clinica',
  perfis:[{id:'profissional',nome:'Profissional',telas:tela,extras:{soMinhaAgenda:true,clinico:true,valores:true}},{id:'recepcao',nome:'Recepcao',telas:tela.slice(0,3),extras:{}}],
  acessos:{[email('profissional')]:{perfil:'profissional',profissional:'Bia'},[email('recepcao')]:'recepcao',[email('sem nome')]:'profissional'}})]);
 await poe('profissionais','pa',{nome:'Ana',ativo:true});await poe('profissionais','pb',{nome:'Bia',ativo:true});await poe('servicos','s',{nome:'Drenagem',preco:120,duracao:30,ativo:true});
 await poe('pacientes','c1',{nome:'Cliente Ficticia',celular:'(47) 90000-0000',ativo:true,status:'Ativo'});
 for(const [i,p,h] of [['aa','Ana','09:00'],['ab','Bia','10:00']]){await poe('agendamentos',i,{pacienteId:'c1',data:DIA,hora:h,duracao:30,profissional:p,procedimento:'Drenagem',status:'Agendado',extras:[]});
  await poe('evolucoes','e'+i[1],{pacienteId:'c1',data:DIA,texto:'Ficticio',profissional:p,bfAutor:p})}
 await poe('anamneses','n',{pacienteId:'c1',data:DIA,bfAutor:'Ana',profissional:'Ana',respostas:[{q:'Tem alergia?',a:'Sim',det2:'DIPIRONA',alerta:true}]});
 if(seg==='beleza')await poe('tratamentos','t',{pacienteId:'c1',procedimento:'Drenagem',sessoesTotal:4,sessoesRealizadas:1,valor:400,statusOrig:'Aprovado',profissional:'Ana',bfAutor:'Ana',pacote:true,data:DIA});
 return db}

async function ensaia(b,pasta,db,quem,largura){
 const seg=PASTAS[pasta],[n,papel]=GENTE[quem],ruins=[],erros=[],ok=(nome,v)=>{if(!v)ruins.push(nome)};
 const srv=http.createServer((q,r)=>{let p=path.join(RAIZ,decodeURIComponent(new URL(q.url,'http://x').pathname));if(p.endsWith(path.sep))p+='index.html';fs.readFile(p,(e,c)=>e||!p.startsWith(RAIZ)?r.writeHead(404).end():r.writeHead(200,{'content-type':TIPOS[p.split('.').pop()]||'application/octet-stream','cache-control':'no-store'}).end(c))});
 await new Promise(k=>srv.listen(0,'127.0.0.1',k));const base=`http://127.0.0.1:${srv.address().port}`;
 const ctx=await b.newContext({viewport:{width:largura,height:860},serviceWorkers:'block'}),cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
 /* Toda leitura e gravacao passa pelo banco com o acesso de quem entrou. */
 const como=(sql,p)=>db.transaction(async t=>{await t.query("select set_config('x.u',$1,true)",[u(n)]);await t.exec('set local role authenticated');return (await t.query(sql,p)).rows});
 try{
  await ctx.route(x=>x.origin===base&&x.pathname==='/segmentos/liberacao.json',rt=>rt.fulfill({json:{segmentos:[seg],perfis:[]}}));
  await ctx.route(x=>x.protocol.startsWith('http')&&x.origin!==base&&x.origin!==NUVEM&&x.host!=='cdn.jsdelivr.net',rt=>rt.abort());
  await ctx.route(x=>x.origin===NUVEM,async rt=>{const q=rt.request(),x=new URL(q.url()),g=k=>x.searchParams.get(k),eq=k=>g(k)?.replace(/^eq\./,''),um=/object/.test(q.headers().accept||''),J=(d,s=200)=>rt.fulfill({status:s,headers:cors,contentType:'application/json',body:JSON.stringify(d)});
   if(q.method()==='OPTIONS')return rt.fulfill({status:200,headers:cors});
   const c={segmento:seg,plano:'completo',nome:'Clinica Ficticia',ativa:true};
   if(x.pathname==='/rest/v1/membros')return J([{clinica_id:C,papel,clinicas:{...c,valido_ate:null}}]);
   if(x.pathname==='/rest/v1/clinicas')return J(um?c:[c]);
   try{
    if(x.pathname==='/rest/v1/registros'){
     if(q.method()==='GET'){const L=await como('select colecao,id,dados,excluido,seq from registros where clinica_id=$1 and seq>$2 and ($3::text is null or colecao=$3) and ($4::text is null or id=$4) order by seq limit 250',[C,Number(g('seq')?.replace('gt.','')||0),eq('colecao')||null,eq('id')||null]);return J(um?L[0]||null:L)}
     const d=[q.postDataJSON()].flat()[0];
     if(q.method()==='POST')return J(await como('insert into registros(clinica_id,colecao,id,dados,excluido) values($1,$2,$3,$4,$5) returning seq',[C,d.colecao,d.id,JSON.stringify(d.dados),!!d.excluido]),201);
     if(q.method()==='PATCH')return J(await como('update registros set dados=coalesce($5::jsonb,dados),excluido=coalesce($6,excluido) where clinica_id=$1 and colecao=$2 and id=$3 and ($4::bigint is null or seq=$4) returning seq',[C,eq('colecao'),eq('id'),eq('seq')||null,d.dados?JSON.stringify(d.dados):null,d.excluido??null]))}
    const f=x.pathname.match(/^\/rest\/v1\/rpc\/(bf_equipe_registros|bf_integrada_\w+)$/)?.[1];
    if(f){const a=q.postDataJSON()||{},k=Object.keys(a).filter(z=>/^p_\w+$/.test(z)),L=await como(`select ${f==='bf_equipe_registros'?'*':'x'} from public.${f}(${k.map((z,i)=>z+'=>$'+(i+1)).join(',')}) x`,k.map(z=>a[z]));return J(f==='bf_equipe_registros'?L:L[0].x)}
   }catch(e){return J({code:e.code||'XX000',message:e.message},e.code==='42501'?403:e.code==='23505'?409:400)}
   if(x.pathname==='/rest/v1/rpc/lm_e_mestre')return J(false);
   if(x.pathname.startsWith('/rest/v1/rpc/'))return J(null);
   return J(um?null:[])});
  const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),exp=Math.floor(Date.now()/1000)+36000;
  await ctx.addInitScript(([k,v])=>{try{localStorage.setItem(k,v)}catch(_){}},['sb-blszdbjpxgtloblxlusr-auth-token',JSON.stringify({access_token:`${b64({alg:'HS256',typ:'JWT'})}.${b64({sub:u(n),role:'authenticated',exp})}.ficticio`,refresh_token:'ficticio',token_type:'bearer',expires_in:36000,expires_at:exp,user:{id:u(n),aud:'authenticated',email:email(quem),user_metadata:{},app_metadata:{}}})]);
  const p=await ctx.newPage();p.on('pageerror',e=>erros.push(e.message));
  await p.goto(base+`/segmentos/${pasta}/`);await p.waitForFunction(()=>typeof UI!=='undefined'&&!UI.auth&&NV.clinicaId&&NV.reconc,null,{timeout:25000});
  const sinc=()=>p.evaluate(async()=>{const livre=async()=>{for(let i=0;i<60&&(bfSyncRodando||NV.ocupado);i++)await new Promise(r=>setTimeout(r,100))};await livre();await sincronizar();await livre()});
  await sinc();
  const v=await p.evaluate(()=>({agenda:S.agendamentos.filter(agVisivel).map(a=>a.id).sort().join(),evol:S.evolucoes.map(e=>e.id).sort().join(),ana:S.anamneses.length,clinico:pode('clinico'),alerta:anaFaixa('c1'),
   lembrete:S.agendamentos.map(a=>confMsg(a)).join('|'),nomes:S.pacientes.map(x=>x.nome).join()}));
  const integrada=seg==='beleza';
  ok('agenda: '+v.agenda,v.agenda===({dona:'aa,ab',profissional:'ab',recepcao:'aa,ab','sem nome':''})[quem]);
  ok('cadastro da cliente',v.nomes==='Cliente Ficticia');
  if(quem==='recepcao')ok('prontuario chegou a recepcao',!v.clinico&&!v.evol&&!v.ana&&!v.alerta);
  else{ok('prontuario: '+v.evol,v.evol===(integrada&&quem!=='dona'?(quem==='profissional'?'eb':''):'ea,eb'));ok('alerta de alergia nao aparece',/DIPIRONA/.test(v.alerta))}
  if(quem!=='sem nome'){ok('lembrete sem nome, clinica ou hora',/Cliente/.test(v.lembrete)&&/Clinica Ficticia/.test(v.lembrete)&&/10:00/.test(v.lembrete));
   await p.evaluate(()=>confEnviar('ab'));await p.waitForTimeout(400);await sinc();
   ok('lembrete enviado nao ficou gravado',(await db.query("select dados->>'confEnviada' x from registros where colecao='agendamentos' and id='ab'")).rows[0].x?.startsWith(new Date().toISOString().slice(0,8)))}
  /* Sem acesso a valores ninguem abre comanda. Sessao de pacote nao e cobrada de novo. */
  if(quem!=='sem nome'){const c=await p.evaluate(()=>{closeModal();comandaDoAgendamento('ab');return {valores:S.comandas.map(c=>c.itens.map(i=>i.valor).join('+')).join(),tela:document.querySelector('#modalRoot')?.innerText||''}});
   if(quem==='recepcao')ok('recepcao abriu comanda',c.valores==='');
   else if(integrada)ok('sessao de pacote cobrada de novo: '+c.valores,!/120/.test(c.valores)&&/pacote/i.test(c.tela));
   else ok('comanda: '+c.valores,c.valores==='120');
   await p.evaluate(()=>{closeModal();for(const c of S.comandas.splice(0))void c;save()});await sinc()}
  ok('rolagem lateral',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(erros.length)ruins.push('erro na pagina: '+erros[0].slice(0,120));
 }catch(e){ruins.push(String(e.message).slice(0,220).replace(/\s+/g,' '))}finally{await ctx.close();srv.close()}
 return ruins}

const b=await pw.chromium.launch({headless:true});let falhas=0;const fila=Object.keys(PASTAS);
await Promise.all(Array.from({length:3},async()=>{while(fila.length){const pasta=fila.shift(),db=await banco(PASTAS[pasta]);let i=0;
 for(const quem of Object.keys(GENTE)){if(quem==='sem nome'&&pasta!=='clinica-integrada')continue;
  const r=await ensaia(b,pasta,db,quem,i++%2?390:1440);falhas+=r.length;console.log((r.length?'FALHA ':'PASS ')+pasta+', '+quem+(r.length?': '+r.join('; '):''))}
 await db.close()}}));
await b.close();console.log('Versao '+versao+': '+(falhas?falhas+' falha(s)':'ensaio aprovado'));process.exit(falhas?1:0);
