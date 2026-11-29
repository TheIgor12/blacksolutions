"""Fluxos sintéticos do editor e do papel timbrado; não acessa a nuvem."""
import os
from playwright.sync_api import sync_playwright
origin=os.getenv('BF_ORIGEM','http://127.0.0.1:8099')
with sync_playwright() as w:
    opts={'args':['--no-sandbox']}
    if os.getenv('BF_CHROME'):opts['executable_path']=os.environ['BF_CHROME']
    b=w.chromium.launch(**opts)
    for path,width in [('/',1440),('/app/',390)]:
        p=b.new_page(viewport={'width':width,'height':900},service_workers='block')
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
        p.goto(origin+path)
        p.evaluate("""()=>{UI.auth=null;NV.ativa=false;S=defaultState();Object.assign(S.config,{segmento:'podologia',clinica:'HappyFEET QA'});
          S.pacientes=[{id:'p',nome:'Pessoa Fictícia'}];bfDocOpen('orc','p');
          window.qaPrint='';window.open=()=>({document:{open(){window.qaPrint=''},write(s){window.qaPrint+=s},close(){}}})}""")
        name=p.locator('[data-index="0"][data-key=nome]');name.fill('Serviço manual')
        value=p.locator('[data-index="0"][data-key=valor]');value.fill('75')
        qty=p.locator('[data-index="0"][data-key=quantidade]');qty.fill('3')
        paid=p.get_by_role('checkbox',name='Pago');paid.check()
        assert not value.is_visible() and '0,00' in p.locator('#bf-doc-total').inner_text()
        paid.uncheck();assert '75,00' in value.input_value() and qty.input_value()=='3'
        assert '225,00' in p.locator('#bf-doc-total').inner_text()
        generate=p.get_by_role('button',name='Salvar e gerar PDF')
        p.evaluate("()=>S.config.bfModeloFundo='data:image/png;base64,AAAA'")
        generate.click()
        a=p.evaluate('qaPrint');assert 'class="timbre" src="data:image/png;base64,AAAA"' in a
        assert '<th>SERVIÇO</th><th>DESCRIÇÃO</th><th>VALOR</th>' in a and '225,00' in a
        p.evaluate("()=>{S.config.clinica='Outra Clínica QA';S.config.bfModeloFundo='data:image/jpeg;base64,BBBB';bfDocOpen('orc','p')}")
        name.fill('Serviço sem preço')
        p.once('dialog',lambda d:d.dismiss());generate.click()
        assert generate.is_visible() and p.evaluate('S.orcamentos.length')==1
        p.once('dialog',lambda d:d.accept());generate.click()
        a=p.evaluate('qaPrint');assert 'data:image/jpeg;base64,BBBB' in a and 'AAAA' not in a and 'R$ 0,00' in a
        p.evaluate("()=>{S.config.bfModeloFundo='';bfDocOpen('orc','p')}")
        name.fill('Serviço já pago');value.fill('75');qty.fill('3');paid.check()
        generate.click()
        a=p.evaluate('qaPrint');assert 'class="timbre"' not in a and '<td class="val">Pago</td>' in a and '75,00' not in a
        assert p.evaluate("()=>{const x=S.orcamentos.at(-1).items[0];return x.pago&&x.valor===0&&x.quantidade===1}")
        print(path,width,'PASS: alternar Pago, valor zero confirmado e timbre por clínica, impressão e rascunho seguros',flush=True)
        p.close()
    b.close()
