/* Lado do computador: gera o QR Code que leva o celular direto para a captura.

   O codigo tem tres minutos e serve uma vez so. Depois de lido, vira um
   bilhete que so grava as onze fotografias daquela ficha, por vinte minutos.
   Bilhete nenhum le registro antigo, exclui ou lista coisa alguma.

   A biblioteca do QR e servida do proprio dominio e entra por importacao
   tardia: so ocupa memoria quando a profissional pede o codigo. */
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
let qrcode=null;

async function biblioteca(){
 if(!qrcode)qrcode=(await import('/vendor/qrcode/qrcode.mjs?v=1.51.4')).default;
 return qrcode;
}

export async function chamarPar(r,acao,extra={}){
 const s=await r.sb.auth.getSession();
 const token=s.data?.session?.access_token;
 if(!token)throw Error('Entre novamente no BlackFlow.');
 const base=r.sb.supabaseUrl||'',chave=r.sb.supabaseKey||'';
 const res=await fetch(base+'/functions/v1/bf-registro-facial-par',{
  method:'POST',cache:'no-store',signal:r.ctrl?.signal,
  headers:{apikey:chave,Authorization:'Bearer '+token,'x-bf-par-acao':acao,
   'X-BF-Clinica':r.clinica,'X-BF-Ficha':r.ficha,'X-BF-Paciente':r.pessoa,...extra}});
 const d=await res.json().catch(()=>null);
 if(!res.ok)throw Error(d?.erro||'Não foi possível preparar o código.');
 return d;
}

/* Desenha o QR num canvas. Sem imagem externa, sem data URL, sem rede. */
export async function desenhar(canvas,texto,lado=260){
 const qr=(await biblioteca())(0,'M');
 qr.addData(texto);
 qr.make();
 const n=qr.getModuleCount(),borda=4,total=n+borda*2;
 const px=Math.max(2,Math.floor(lado/total));
 canvas.width=canvas.height=total*px;
 const cx=canvas.getContext('2d');
 cx.fillStyle='#ffffff';cx.fillRect(0,0,canvas.width,canvas.height);
 cx.fillStyle='#000000';
 for(let l=0;l<n;l++)for(let c=0;c<n;c++)
  if(qr.isDark(l,c))cx.fillRect((c+borda)*px,(l+borda)*px,px,px);
 return {modulos:n,ladoPx:canvas.width};
}

export function endereco(codigo){
 if(!UUID.test(codigo))throw Error('Código fora do formato.');
 return location.origin+'/registro-facial/entrada.html#p='+codigo;
}

/* Monta o bloco inteiro dentro de el. Devolve uma funcao para encerrar. */
export async function montarQR(el,r,aoExpirar){
 el.replaceChildren();
 const caixa=document.createElement('div');caixa.className='bf-rf-qr';
 const cv=document.createElement('canvas');
 cv.setAttribute('role','img');
 cv.setAttribute('aria-label','Código QR para abrir a câmera no celular');
 const txt=document.createElement('p');
 const prazo=document.createElement('p');prazo.className='bf-rf-prazo';
 caixa.append(cv,txt,prazo);el.append(caixa);

 let relogio=null,vivo=true;
 const parar=()=>{vivo=false;clearInterval(relogio);relogio=null;};

 try{
  const d=await chamarPar(r,'parear');
  if(!vivo)return parar;
  const url=endereco(d.codigo);
  await desenhar(cv,url);
  if(!vivo)return parar;
  txt.textContent='Abra a câmera do celular e aponte para este código. '+
   'Serve em qualquer celular, pelo Safari do iPhone ou pelo Chrome do Android. '+
   'Não precisa instalar nada e não precisa de senha.';
  const fim=Date.now()+(d.segundos||180)*1000;
  const tique=()=>{
   const s=Math.max(0,Math.round((fim-Date.now())/1000));
   prazo.textContent=s>0?'Este código vale por mais '+s+' segundo(s).'
                        :'Este código expirou. Gere outro.';
   if(s<=0){parar();cv.style.opacity='.25';if(typeof aoExpirar==='function')aoExpirar();}
  };
  tique();relogio=setInterval(tique,1000);
 }catch(e){
  parar();
  txt.textContent=String(e?.message||e);
  cv.remove();
 }
 return parar;
}
