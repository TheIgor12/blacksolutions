// Troca só a entrada da análise, nunca a prévia nem o recorte fotográfico.
export function reducaoFps({limite=12,intervalos=10}={}){
 let anterior=null,count=0,total=0,reduzida=false;
 return {
  medir(t){
   if(reduzida)return true;
   if(anterior!==null&&t>anterior){const passo=t-anterior;
    if(passo>500){count=0;total=0;}else{count++;total+=passo;}
    if(count>=intervalos){reduzida=1000*count/total<limite;count=0;total=0;}
   }
   anterior=t;return reduzida;
  },
  reset(){anterior=null;count=0;total=0;reduzida=false;}
 };
}
export function entradaDeAnalise(video,s,criar){
 if(!s)return video;
 const w=video.videoWidth,h=video.videoHeight;
 const escala=Math.min(1,480/Math.max(w,h));
 if(escala===1)return video;
 const c=criar(),nx=Math.max(1,Math.round(w*escala)),ny=Math.max(1,Math.round(h*escala));
 if(c.width!==nx||c.height!==ny){c.width=nx;c.height=ny;}
 c.getContext('2d',{alpha:false}).drawImage(video,0,0,nx,ny);
 return c;
}
