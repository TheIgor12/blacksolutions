// Injeta o cliente candidato sobre a agenda atual apenas para homologação isolada.
export function agendaCandidata(html){
 const antes=" const multi=await sb.rpc('agendar_online_multi',{p_slug:slug,p_nome:nome,p_telefone:tel,";
 if(!html.includes(antes))throw Error('A agenda base mudou: revisar integracao');
 return html.replace(antes,` let multi;
 if(new URLSearchParams(location.search).get('via')==='connect'){
  const p={p_slug:slug,p_nome:nome,p_telefone:tel,p_servicos:L.map(x=>x.nome),
    p_profissional:E.prof||'',p_data:E.dia,p_hora:E.hora};
  const fp=JSON.stringify(p);
  let chave;
  try{
   const index='bf-connect-tentativa:'+slug;
   const ant=JSON.parse(sessionStorage.getItem(index)||'null');
   // Guarda apenas um hash do pedido e sua chave, nunca nome ou telefone.
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fp)))).map(x=>x.toString(16).padStart(2,'0')).join('');
   chave=ant?.hash===hash?ant.chave:crypto.randomUUID();
   sessionStorage.setItem(index,JSON.stringify({hash,chave}));
   const resp=await fetch('/a/connect-reserva-qa',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({...p,p_chave:chave})});
   if(!resp.ok) throw Error('Resposta indisponível');
   multi=await resp.json();
   if(multi.data?.ok)sessionStorage.removeItem(index);
  }catch{
   E.erro='Não consegui confirmar a resposta. Tente novamente sem alterar os dados.';
   render();return;
  }
 }else multi=await sb.rpc('agendar_online_multi',{p_slug:slug,p_nome:nome,p_telefone:tel,`)
  // Uma confirmação rápida pode remover o formulário antes do scroll agendado.
  .replace("document.getElementById('fNome').scrollIntoView","document.getElementById('fNome')?.scrollIntoView")
  .replace("const semFuncao=multi.error&&","const semFuncao=new URLSearchParams(location.search).get('via')!=='connect'&&multi.error&&");
}
