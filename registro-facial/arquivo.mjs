export const TAM_MAX=2440000;
export const MAX_FOTO=220000;
const MAGIC=new Uint8Array([66,70,82,70,4,11]); // BFRF, formato 4, 11 imagens
const CAMPOS=['guinada','inclinacao','rolagem'], HEADER=118;
const SETE=Object.freeze([4,3,2,5,6,9,10]),NOVO_HEADER=6+7*4+2+7*6,MANUAL=-32768;
const emDecimos=(m,k)=>Number.isFinite(m?.[k])&&Math.abs(m[k])<=180?Math.round(m[k]*10):null;
export async function empacotar(fotos,medicoes){
 if(fotos?.length===7)return empacotarSete(fotos,medicoes);
 if(fotos.length!==11||fotos.some(f=>!(f instanceof Blob)||f.size<32||f.size>MAX_FOTO||f.type!=='image/jpeg'))throw Error('A sequência está incompleta.');
 if(!Array.isArray(medicoes)||medicoes.length!==11||medicoes.some((x,i)=>x?.indice!==i||![0,1].includes(x?.bruto)))throw Error('Falta a conferência do enquadramento.');
 const h=new Uint8Array(HEADER);h.set(MAGIC);const d=new DataView(h.buffer);
 fotos.forEach((f,i)=>d.setUint32(6+4*i,f.size));
 d.setUint16(50,medicoes.reduce((bits,m,i)=>bits|(m.bruto<<i),0));
 for(const [i,m] of medicoes.entries())for(const [j,k] of CAMPOS.entries()){
  const a=emDecimos(m,k);if(a===null)throw Error('Falta a medição de um dos ângulos.');
  d.setInt16(52+i*6+j*2,a);
 }
 return new Blob([h,...fotos],{type:'application/octet-stream'});
}
function empacotarSete(fotos,medicoes){
 if(!Array.isArray(medicoes)||medicoes.length!==7||!SETE.every((id,j)=>{
  const f=fotos[j],m=medicoes[j];
  return f instanceof Blob&&f.size>=32&&f.size<=MAX_FOTO&&f.type==='image/jpeg'&&m?.indice===id&&[0,1].includes(m.bruto)&&
    (id===9?m.manual===true&&CAMPOS.every(k=>m[k]===null):m.manual!==true&&CAMPOS.every(k=>emDecimos(m,k)!==null));
 }))throw Error('Série de sete fotos incompleta ou fora de ordem.');
 const h=new Uint8Array(NOVO_HEADER),d=new DataView(h.buffer);
 h.set([66,70,82,70,5,7]);
 fotos.forEach((f,j)=>d.setUint32(6+4*j,f.size));
 d.setUint16(34,medicoes.reduce((bits,m)=>bits|(m.bruto<<m.indice),0));
 medicoes.forEach((m,j)=>CAMPOS.forEach((k,i)=>d.setInt16(36+j*6+i*2,m.indice===9?MANUAL:emDecimos(m,k))));
 return new Blob([h,...fotos],{type:'application/octet-stream'});
}
function separarSete(bytes){
 if(bytes.length<NOVO_HEADER+7*32||bytes.length>NOVO_HEADER+7*MAX_FOTO||bytes[5]!==7)throw Error('Série de sete fotos inválida.');
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),fotos=Array(11),medidas=Array(11).fill(null);
 const flags=dv.getUint16(34),permitidas=SETE.reduce((mask,id)=>mask|(1<<id),0);
 if((flags&~permitidas)!==0)throw Error('Enquadramento inválido.');
 let off=NOVO_HEADER;
 for(const [j,id] of SETE.entries()){
  const n=dv.getUint32(6+4*j),m=CAMPOS.map((_,i)=>dv.getInt16(36+j*6+i*2));
  if(id===9?!m.every(v=>v===MANUAL):m.some(v=>Math.abs(v)>1800))throw Error('Medição inválida.');
  if(n<32||n>MAX_FOTO||off+n>bytes.length)throw Error('Fotografia fora do formato do registro.');
  const f=bytes.subarray(off,off+n);
  if(!jpeg720(f))throw Error('Fotografia fora do formato do registro.');
  fotos[id]=f;medidas[id]=id===9?[null,null,null]:m;off+=n;
 }
 if(off!==bytes.length)throw Error('Arquivo fora do formato do registro.');
 return Object.assign(fotos,{brutos:flags,medidas,total:7,protocolo:5});
}
function jpeg720(b){
 if(b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return false;
 let i=2, dimensao=false;
 while(i<b.length-4){
  if(b[i++]!==255)return false;
  while(b[i]===255)i++;
  const m=b[i++], n=b[i]*256+b[i+1],end=i+n;
  if(n<2||end>b.length-2)return false;
  if(m===0xda)return dimensao;
  if([0xc0,0xc1,0xc2].includes(m)){
   if(dimensao||n<8||b[i+2]!==8||b[i+3]*256+b[i+4]!==720||b[i+5]*256+b[i+6]!==720)return false;
   dimensao=true;
  }else if(![0xc4,0xdb,0xdd,0xe0,0xe2].includes(m))return false;
  i=end;
 }
 return false;
}
export function separar(bytes){
 if(bytes instanceof Uint8Array&&bytes[0]===66&&bytes[1]===70&&bytes[2]===82&&bytes[3]===70&&bytes[4]===5)return separarSete(bytes);
 if(!(bytes instanceof Uint8Array)||bytes.length<404||bytes.length>TAM_MAX||!MAGIC.every((b,i)=>i===4?[3,4].includes(bytes[i]):bytes[i]===b))throw Error('Arquivo fora do formato do registro.');
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), fotos=[];
 const flags=dv.getUint16(50);if(flags>2047)throw Error('Enquadramento inválido.');
 let off=bytes[4]===4?HEADER:52;
 if(bytes.length<off+352)throw Error('Arquivo fora do formato do registro.');
 const medidas=bytes[4]===4?Array.from({length:11},(_,i)=>CAMPOS.map((_,j)=>dv.getInt16(52+i*6+j*2))):null;
 if(medidas?.some(a=>a.some(n=>Math.abs(n)>1800)))throw Error('Ângulo inválido.');
 for(let i=0;i<11;i++){
  const n=dv.getUint32(6+4*i);
  if(n<32||n>MAX_FOTO||off+n>bytes.length)throw Error('Fotografia fora do formato do registro.');
  const f=bytes.subarray(off,off+n);
  if(!jpeg720(f))throw Error('Fotografia fora do formato do registro.');
  fotos.push(f);off+=n;
 }
 if(off!==bytes.length)throw Error('Arquivo fora do formato do registro.');
 return Object.assign(fotos,{brutos:flags,medidas,total:11,protocolo:bytes[4]});
}
