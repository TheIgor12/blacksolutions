import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const BASE='https://connectblackflow.app.br';
const ID=/^[a-z0-9](?:[a-z0-9-]{1,39})[a-z0-9]$/;
const UF=new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
const TIPO=new Set(['podologia','odontologia','estetica','biomedicina','beleza','barbearia']);
const fotoHost='https://blszdbjpxgtloblxlusr.supabase.co';
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const tidy=(s,max)=>typeof s==='string'&&s.trim().length<=max?s.trim():'';
export const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const rota=s=>norm(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const validoHora=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function fotoComercial(url) {
  try {
    const p=new URL(url);
    return p.origin===fotoHost && !p.username && !p.password && !p.search && !p.hash &&
      /^\/storage\/v1\/object\/public\/connect-fotos\/[a-z0-9-]{36}\/[a-z0-9_-]{1,72}\.(webp|jpg|png)$/i.test(p.pathname)?p.href:'';
  } catch {return '';}
}
export function perfil(raw){
  if(!raw||raw.publicado!==true||raw.agenda_ativa!==true||!ID.test(tidy(raw.slug,41)))return null;
  const slug=raw.slug.trim(),titulo=tidy(raw.titulo,100),cidade=tidy(raw.cidade,60),uf=tidy(raw.uf,2),segmento=tidy(raw.segmento,30),capa=fotoComercial(raw.capa);
  const servicos=(Array.isArray(raw.servicos)?raw.servicos:[]).slice(0,48).map(x=>tidy(x,90)).filter(Boolean);
  const profissionais=(Array.isArray(raw.profissionais)?raw.profissionais:[]).slice(0,32).map(x=>tidy(x,90)).filter(Boolean);
  const horarios=(Array.isArray(raw.horarios)?raw.horarios:[]).slice(0,35).flatMap(x=>
    x&&Number.isInteger(x.dia)&&x.dia>=0&&x.dia<=6&&validoHora(x.abre)&&validoHora(x.fecha)&&x.abre<x.fecha?
    [{dia:x.dia,abre:x.abre,fecha:x.fecha}]:[]);
  if(!titulo||!cidade||!rota(cidade)||!UF.has(uf)||!TIPO.has(segmento)||!capa||!servicos.length||!profissionais.length||!horarios.length)return null;
  return {slug,titulo,cidade,uf,segmento,capa,servicos,profissionais,horarios,descricao:tidy(raw.descricao,450),bairro:tidy(raw.bairro,80)};
}
export function buscar(itens,{cidade='',uf='',segmento='',termo='',limite=40}={}) {
  const q=norm(termo).slice(0,100).split(/\s+/).filter(Boolean);
  const cap=Number.isFinite(Number(limite))?Math.min(100,Math.max(1,Math.floor(Number(limite)))):40;
  return itens.filter(p=>(!cidade||norm(p.cidade)===norm(cidade))&&(!uf||p.uf===String(uf).toUpperCase())&&(!segmento||p.segmento===norm(segmento))&&q.every(x=>norm([p.titulo,p.descricao,...p.servicos].join(' ')).includes(x))).slice(0,cap);
}
const nomes=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const layout=(title,body,canonical,noindex)=>`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">${noindex?'<meta name="robots" content="noindex,nofollow">':''}<title>${esc(title)} | BlackFlow Connect</title><link rel="canonical" href="${BASE}${canonical}"></head><body><header><a href="/">BlackFlow Connect</a></header><main>${body}</main></body></html>`;
export async function gerar(raw,out,{noindex=true, atribuicaoQA=false}={}){
 if(!Array.isArray(raw))throw Error('A projeção da vitrine precisa ser uma lista.');
 // Diretório novo a cada release. Nunca reutilizar HTML antigo de perfil despublicado.
 await mkdir(out,{recursive:false});
 const itens=raw.map(perfil).filter(Boolean).sort((a,b)=>a.slug.localeCompare(b.slug,'pt-BR'));
 const unicos=new Set();
 for(const p of itens){if(unicos.has(p.slug))throw Error('Slug de perfil duplicado. Geração interrompida.');unicos.add(p.slug);}
 const agendaDe=slug=>{
   const u=new URL('https://blackflow.app.br/a/');
   u.searchParams.set('c',slug);
   if(atribuicaoQA)u.searchParams.set('via','connect');
   return u.href;
 };
 const mapa=new Map(),rotas=[];
 const adicionar=async (r,html)=>{const dest=path.join(out,r.slice(1),'index.html');await mkdir(path.dirname(dest),{recursive:true}); await writeFile(dest,html,{flag:'wx'});rotas.push(r)};
 for(const p of itens){
   const key=`/em/${p.uf.toLowerCase()}/${rota(p.cidade)}/${p.segmento}/`;
   if(!mapa.has(key))mapa.set(key,[]);
   mapa.get(key).push(p);
   const r=`/p/${p.slug}/`;const agenda=agendaDe(p.slug);
   await adicionar(r,layout(p.titulo,`<h1>${esc(p.titulo)}</h1><p>${esc(p.cidade)}, ${esc(p.uf)}${p.bairro?' · '+esc(p.bairro):''}</p><img src="${esc(p.capa)}" alt="Imagem comercial do estabelecimento" width="640" height="360"><p>${esc(p.descricao)}</p><h2>Serviços</h2><ul>${p.servicos.map(s=>'<li>'+esc(s)+'</li>').join('')}</ul><h2>Profissionais</h2><ul>${p.profissionais.map(s=>'<li>'+esc(s)+'</li>').join('')}</ul><h2>Funcionamento</h2><ul>${p.horarios.map(h=>'<li>'+nomes[h.dia]+': '+h.abre+' às '+h.fecha+'</li>').join('')}</ul><p><a href="${esc(agenda)}" rel="noreferrer">Ver horários na agenda oficial do BlackFlow</a></p>`,r,noindex));
 }
 for(const [r,lista] of mapa){
  const p=lista[0],title=p.segmento+' em '+p.cidade+', '+p.uf;
  const cards=lista.map(q=>`<li><a href="/p/${q.slug}/">${esc(q.titulo)}</a> <a href="${esc(agendaDe(q.slug))}" rel="noreferrer" aria-label="Ver horários: ${esc(q.titulo)}">Ver horários</a></li>`).join('');
  await adicionar(r,layout(title,`<h1>${esc(title)}</h1><ul>${cards}</ul>`,r,noindex));
 }
 const sitemap=noindex?[]:[...rotas].sort();
 await writeFile(path.join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemap.map(r=>'<url><loc>'+BASE+r+'</loc></url>').join('')}</urlset>\n`,{flag:'wx'});
 return {perfis:itens.length,paginasLocais:mapa.size,indexadas:sitemap.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [origem,destino]=process.argv.slice(2);
 if(!origem||!destino)throw Error('Uso: node gerar.mjs projecao.json pasta-nova');
 console.log(await gerar(JSON.parse(await readFile(origem,'utf8')),destino));
}
