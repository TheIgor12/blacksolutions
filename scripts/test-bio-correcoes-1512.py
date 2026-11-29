"""Ensaio do foco clínico, do modelo sem obstrução e da comparação privada.
BF_CHROMIUM=/caminho/chromium python scripts/test-bio-correcoes-1512.py
"""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import os

root=Path(__file__).resolve().parent.parent
src=(root/'scripts/test-modulos-clinicos-149.cjs').read_text()
a=src.index('({segment,screen})=>')
fixture=src[a:src.index(',{segment,screen});',a)]
chart='30000000-0000-0000-0000-000000000001'
nid=lambda n: f'50000000-0000-0000-0000-{n:012d}'
mock_origin='https://fixture-bio.supabase.co'

class Quiet(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):
  super().__init__(*args,directory=root,**kwargs)
 def log_message(self,*args):
  pass

with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server,sync_playwright() as w:
 Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}'
 sample=(root/'estetmapa/frontal.webp').read_bytes()
 b=w.chromium.launch(executable_path=os.environ.get('BF_CHROMIUM'),args=['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 try:
  for width,entry in ((390,'/app/'),(1440,'/')):
   p=b.new_page(viewport={'width':width,'height':920},has_touch=width==390,service_workers='block')
   errors=[]; requests=[]
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('request',lambda r:requests.append(r.url))
   def route(r):
    if r.request.url.startswith(url+'/'): return r.continue_()
    if r.request.url.startswith(mock_origin+'/storage/v1/object/sign/bf-prontuarios/'):
     return r.fulfill(content_type='image/webp',body=sample)
    return r.abort()
   p.route('**/*',route)
   p.goto(url+entry)
   p.evaluate(fixture,{'segment':'biomedicina','screen':'estetmapa'})
   p.evaluate("""() => {
    const rpc=NV.sb.rpc;
    NV.sb.rpc=(name,args)=>name==='bs_assinante_meu'?new Promise(r=>{window.auditAssinante=r}):rpc(name,args);
   }""")
   p.locator('#bf-em-paciente').select_option(chart)
   panel=p.locator('details[data-bfvc-panel]').first
   panel.locator('summary').click()
   stage=panel.locator('[data-bfvc-detailed]')
   p.wait_for_function("() => document.querySelector('[data-bfvc-detailed]')?.dataset.bfRenderedHair==='false'",timeout=20000)
   assert stage.is_visible()
   assert not any('hair_bob02.glb' in u or 'hair_short02.glb' in u for u in requests)
   panel.locator('[data-bfvc-view="90"]').click()
   assert panel.locator('[data-bfvc-angle]').inner_text()=='90°'
   p.wait_for_function('() => typeof window.auditAssinante==="function"')
   p.evaluate("""() => {
    window.auditPainel=document.querySelector('[data-bfvc-panel]');
    window.auditAssinante({data:{tem:true,numero:25},error:null});
   }""")
   p.wait_for_function('() => bfAssinanteDado()?.numero===25')
   assert panel.evaluate('x => x===window.auditPainel && x.open')
   assert panel.locator('[data-bfvc-angle]').inner_text()=='90°'
   p.evaluate("openModal('<h3>Minha conta</h3><div class=\"row\">Ensaio</div>')")
   assert 'nº 025' in p.locator('.bf-ass-linha').inner_text()
   p.evaluate('closeModal()')
   p.evaluate("""({chart,base,ids}) => {
     const clinic=NV.clinicaId;
     const mk=(id,v,e,chartId=chart)=>({id,clinica_id:clinic,prontuario_id:chartId,tipo:'fotografia',
      nome_arquivo:'Foto de ensaio',storage_path:clinic+'/'+chartId+'/foto-clinica/'+id+'.png',
      criado_em:'2026-01-05T17:00:00Z',foto_vista:v,foto_expressao:e});
     const aux='30000000-0000-0000-0000-000000000002';
     window.__testRows.bf_anexos_clinicos=[mk(ids[0],'frontal','repouso'),mk(ids[1],'frontal','repouso'),
       mk(ids[2],'frontal','contracao'),mk(ids[3],'perfil_direito',null),mk(ids[4],'frontal','repouso',aux),
       {...mk(ids[5],'frontal','repouso'),storage_path:'outro/caminho.png'}];
     window.signed=[];
     NV.sb.supabaseUrl=base;
     NV.sb.storage={from:bucket=>({createSignedUrl:async(path,ttl)=>{
       window.signed.push({bucket,path,ttl});
       return {data:{signedUrl:base+'/storage/v1/object/sign/bf-prontuarios/'+path+'?token=ficticio'},error:null};
     }})};
     go('bfclinico');
   }""",{'chart':chart,'base':mock_origin,'ids':[nid(i) for i in range(1,7)]})
   p.locator('#bfpatient').select_option('P1')
   p.get_by_role('button',name='Abrir / criar').click()
   p.get_by_text('Comparar fotos de evolução',exact=True).click()
   sa=p.locator('[data-fc-a]');sb=p.locator('[data-fc-b]');go=p.locator('[data-fc-ver]')
   sa.wait_for()
   assert sa.locator('option').count()==5
   assert sa.locator('option').nth(1).inner_text().endswith('Frontal · Em repouso')
   assert p.locator('[data-fc-fotos]').is_hidden()
   sa.select_option(nid(1))
   for reject in (1,3,4):
    sb.select_option(nid(reject))
    assert go.is_disabled()
    assert p.evaluate('window.signed.length')==0
   sb.select_option(nid(2));go.click()
   p.locator('[data-fc-fotos]').wait_for()
   p.wait_for_function("() => [...document.querySelectorAll('[data-fc-fotos] img')].every(i=>i.complete&&i.naturalWidth>0)")
   assert p.evaluate("window.signed.length===2 && window.signed.every(x=>x.bucket==='bf-prontuarios'&&x.ttl===60)")
   sb.select_option(nid(3))
   assert p.locator('[data-fc-fotos]').is_hidden()
   assert p.locator('[data-fc-fotos] img[src]').count()==0
   sb.select_option(nid(2))
   p.evaluate("""() => {
    NV.sb.storage={from:()=>({createSignedUrl:async()=>({data:{signedUrl:'https://other.supabase.co/raw'},error:null})})}
   }""")
   go.click()
   p.get_by_text('Não foi possível abrir as duas fotos privadas.').wait_for()
   assert not any('other.supabase.co' in x for x in requests)
   assert p.evaluate('document.documentElement.scrollWidth')<=width+1
   assert errors==[],errors
   print(f'{entry} {width}px: render de assinante preserva ângulo e painel; face sem cabelo; comparação clínica privada e validações aprovadas.')
   p.close()
 finally:
  b.close()
  server.shutdown()
