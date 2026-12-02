// Gateway HTTP de homologação. Apenas loopback e bancos descartáveis.
// O callback roda no servidor. Nunca passe credencial interna ao navegador.
import {createServer} from 'node:http';
const campos=['p_chave','p_slug','p_nome','p_telefone','p_servicos','p_profissional','p_data','p_hora'];
const str=(x,min,max)=>typeof x==='string'&&x.length>=min&&x.length<=max;
const slug=/^[a-z0-9][a-z0-9-]{1,79}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function valido(p){
 return p&&Object.keys(p).length===campos.length&&campos.every(k=>Object.hasOwn(p,k))&&
 uuid.test(p.p_chave)&&slug.test(p.p_slug)&&str(p.p_nome,3,120)&&str(p.p_telefone,10,13)&&/^\d+$/.test(p.p_telefone)&&
 Array.isArray(p.p_servicos)&&p.p_servicos.length>=1&&p.p_servicos.length<=3&&p.p_servicos.every(x=>str(x,1,180))&&
 str(p.p_profissional,0,120)&&typeof p.p_data==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(p.p_data)&&
 typeof p.p_hora==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(p.p_hora);
}
export async function iniciarGatewayQA({reservar,limite=30,janelaMs=60_000,agora=Date.now}){
 const limites=new Map();
 const server=createServer({requestTimeout:5000,headersTimeout:4000},async(req,res)=>{
  const enviar=(status,data,error=null,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify({data,error}));};
  const falha=(status,message,headers)=>enviar(status,null,{message},headers);
  if(req.url!=='/a/connect-reserva-qa')return falha(404,'Rota indisponível.');
  if(req.method!=='POST')return falha(405,'Método inválido.',{'Allow':'POST'});
  if(req.headers.origin&&req.headers.origin!=='https://blackflow.app.br')return falha(403,'Origem não autorizada.');
  if(!(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))return falha(415,'Formato inválido.');
  if(+req.headers['content-length']>4096)return falha(413,'Pedido muito grande.');
  const hora=agora(),ip=req.socket.remoteAddress;
  for(const [k,v] of limites)if(v.ate<=hora)limites.delete(k);
  const entrada=limites.get(ip)||{n:0,ate:hora+janelaMs};
  if(entrada.n>=limite)return falha(429,'Aguarde e tente novamente.',{'Retry-After':String(Math.ceil((entrada.ate-hora)/1000))});
  entrada.n++;limites.set(ip,entrada);
  try{
   let tamanho=0;const blocos=[];
   for await(const b of req){
    tamanho+=b.length;
    if(tamanho>4096){falha(413,'Pedido muito grande.',{'Connection':'close'});return;}
    blocos.push(b);
   }
   let p;
   try{p=JSON.parse(Buffer.concat(blocos).toString('utf8'));}
   catch{return falha(400,'Pedido inválido.');}
   if(!valido(p))return falha(400,'Confira os dados da reserva.');
   const result=await reservar(p);
   return enviar(200,result);
  }catch(e){
   if(e?.code==='P0001'||e?.code==='PT409')return falha(200,'Agenda indisponível no momento.');
   if(!res.headersSent)return falha(503,'Não foi possível confirmar agora.');
  }
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {url:'http://127.0.0.1:'+server.address().port+'/a/connect-reserva-qa',fechar:()=>new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()))};
}
