"""Teste de Recepção com registros fictícios, sem rede ou produção.
python -m http.server 8099; BF_CHROME=/caminho/chromium python scripts/test-perfis-agenda-1512.py
"""
import os
from playwright.sync_api import sync_playwright

ORIGIN=os.getenv('BF_ORIGEM','http://127.0.0.1:8099')
SEGS=['podologia','estetica','beleza','barbearia','biomedicina','odontologia']
FIXTURE="""(seg)=> {
  S=defaultState();UI.auth=null;UI.regrasOk=1;UI.segPerguntado=true;UI.planoPerguntado=true;
  Object.assign(NV,{ativa:true,sb:null,clinicaId:null,papel:'membro',plano:'completo',sessao:{user:{id:'equipe-qa',email:'recepcao@example.test'}}});
  Object.assign(S.config,{segmento:seg,clinica:'Clínica de Teste',plano:'completo',acessos:{'recepcao@example.test':'recepcao','prof1@example.test':'profissional'}});
  S.profissionais=Array.from({length:6},(_,i)=>({id:'prof'+(i+1),nome:'Profissional QA '+(i+1),ativo:true}));
  S.pacientes=[{id:'p',nome:'Pessoa Fictícia QA',celular:'47900000000',foto:'data:image/png;base64,TESTE',alta:{tipo:'alta',procedimento:'ALTA PRIVADA QA'}}];
  S.anamneses=[{id:'anam',pacienteId:'p',data:todayISO(),respostas:[{q:'Pergunta protegida QA?',a:'RESPOSTA PRIVADA QA',alerta:true,tipo:'texto'}]}];
  S.evolucoes=[{id:'ev',pacienteId:'p',data:todayISO(),texto:'EVOLUÇÃO PRIVADA QA'}];
  S.documentos=[{id:'doc',pacienteId:'p',data:todayISO(),tipo:'Exame',titulo:'EXAME PRIVADO QA'}];
  S.fotos=[{id:'foto',pacienteId:'p',data:todayISO(),area:'FOTO PRIVADA QA'}];
  S.servicos=[{id:'svc',nome:'Atendimento QA',preco:100,duracao:30,ativo:true}];
  go('agenda');
}"""

with sync_playwright() as pw:
    opt={'args':['--no-sandbox']}
    if os.getenv('BF_CHROME'): opt['executable_path']=os.environ['BF_CHROME']
    browser=pw.chromium.launch(**opt)
    for seg in SEGS:
        for route,w in [('/',1440),('/app/',390)]:
            page=browser.new_page(viewport={'width':w,'height':930},service_workers='block')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(ORIGIN+'/') else r.abort())
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(ORIGIN+route)
            page.evaluate(FIXTURE,seg)
            assert page.evaluate("()=>S.profissionais.length===6&&perfilAtual()?.id==='recepcao'&&!pode('clinico')")
            page.evaluate("()=>agForm(null,null,{data:addDays(todayISO(),3),hora:'10:15'})")
            modal=page.locator('#modalRoot')
            modal.locator('[name=paciente]').fill('Pessoa Fictícia QA')
            assert not modal.get_by_role('button',name='Anamnese').count()
            assert 'data:image/png;base64,TESTE' not in modal.inner_html()
            modal.locator('[name=profissional]').fill('Profissional QA 6')
            modal.locator('[name=procedimento]').fill('Atendimento QA')
            modal.locator('#mfSave').click()
            result=page.evaluate("()=>[S.pacientes.length,S.agendamentos[0]?.pacienteId,S.agendamentos[0]?.profissional]")
            assert result==[1,'p','Profissional QA 6'],(seg,result)
            page.evaluate("()=>agModal(S.agendamentos[0].id)")
            assert not modal.get_by_role('button',name='Anamnese').count()
            assert not modal.get_by_role('button',name='Prontuário').count()
            assert not modal.get_by_role('button',name='Foto',exact=True).count()
            assert 'ALTA PRIVADA QA' not in modal.inner_text()
            assert modal.get_by_role('button',name='Editar').is_visible()
            page.evaluate("()=>{closeModal();go('pacientes')}")
            assert page.locator('main button[title=Anamnese]').count()==0
            page.evaluate("()=>go('paciente','p')")
            for label in ['Anamnese','Prontuário','Exames','Evolução','Documentos','Receituário']:
                assert not page.locator('main,.tabs,.phd').get_by_role('button',name=label,exact=True).count(),(label,seg)
            assert 'RESPOSTA PRIVADA QA' not in page.locator('main').inner_text()
            page.evaluate("()=>{go('anamnese');go('exames')}")
            assert page.evaluate("()=>UI.view!=='exames'&&UI.view!=='anamnese'")
            # Um membro sem perfil não ganha acesso administrativo; profissional autorizado conserva a ação clínica.
            page.evaluate("()=>{NV.sessao.user.email='novo@example.test';go('agenda')}")
            assert page.evaluate("()=>perfilAtual()?.id==='sem-perfil'&&!pode('clinico')&&!pode('exportar')")
            page.evaluate("()=>{NV.sessao.user.email='prof1@example.test';agModal(S.agendamentos[0].id)}")
            modal.get_by_role('button',name='Anamnese').click()
            assert page.get_by_text('RESPOSTA PRIVADA QA',exact=True).is_visible()
            assert not errors,errors
            assert page.evaluate("""()=>{NV.clinicaId='fixture';NV.papel='admin';
              const admin=bfChaveCacheClinica();NV.papel='membro';
              const member=bfChaveCacheClinica();NV.sessao.user.id='outra-pessoa';
              return admin!==member&&member!==bfChaveCacheClinica()}""")
            print('PASS',seg,route,w,'6 profissionais, recepção agenda/reagenda sem prontuário, profissional clínico preservado',flush=True)
            page.close()
    browser.close()
