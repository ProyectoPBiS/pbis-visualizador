"""Solo solicitudes locales y receptores simulados. Las claves sintéticas viven en memoria."""
from pathlib import Path
import subprocess as sp,json
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[2]
repo=base
generator="""
const A=require('./src/project-accounts.js'),P=require('./src/protected-project.js'),d=require('./tests/protected-fixture.cjs').data(),crypto=require('node:crypto');
(async()=>{const center=d.students[0].Campus;
 const accounts=A.accounts(A.plan(d,center),false,{orientationPassword:crypto.randomUUID(),orientationUsername:'prueba'});
 const built=await P.build({center,accounts,data:d});
 const views=[];
 for(const a of accounts){
    const session=await P.open(built.text,a.username,a.password);
    const members=session.data.students;
    const ids=new Set(members.map(r=>r.ID));
    const links=members.flatMap(r=>['relaciones_red','bullying_red','mediacion_red'].flatMap(f=>r[f]||[]));
    views.push({n:members.length,classes:new Set(members.map(r=>r.Grupo)).size,linksInScope:links.every(l=>ids.has(l.id)),permitted:members.every(r=>session.grant.allowed.includes(P.classKey(r))),admin:!!session.admin,export:session.grant.canExportPdf});
 }
 const rows=await Promise.all(accounts.slice(1).map(async a=>(await P.open(built.text,a.username,a.password)).data.students.map(r=>r.ID)));
 console.log(JSON.stringify({proj:built.text,users:accounts.map(a=>[a.username,a.password]),views,intersection:rows[0].filter(id=>rows[1].includes(id)).length}));
})();
"""
r=sp.run(['node','-e',generator],cwd=repo,stdout=sp.PIPE,stderr=sp.DEVNULL)
assert not r.returncode
pack=json.loads(r.stdout)
info={'perfiles':pack['views'],'interseccion':pack['intersection'],'sesiones':{}}
assert pack['intersection']==0 and sum(i['n'] for i in pack['views'][1:])==pack['views'][0]['n']==6
assert all(v['linksInScope'] and v['permitted'] for v in pack['views'])
assert [v['admin'] for v in pack['views']]==[True,False,False]
(base/'test-results').mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,channel='msedge' if __import__('os').name=='nt' else None)
    info['edge']=browser.version
    for case in ('sin_aportaciones','borrador','fallo','confirmado','cierre_manual'):
        ctx=browser.new_context(service_workers='block',viewport={'width':390,'height':844})
        events=[]
        def local(route):
            request=route.request
            if request.url.startswith('file:'):return route.continue_()
            if request.url.startswith('https://formspree.io/f/') and request.method=='POST':
                data=request.post_data_json
                body=json.dumps(data,ensure_ascii=False)
                events.append({'campos':sorted(data.keys()),'sin_clave_ni_archivo':not any(secret in body for secret in [pack['users'][1][1],'prueba.pbis','PBIS-PROTECTED/'])})
                return route.fulfill(status=503 if case=='fallo' else 200,json={'ok':case!='fallo'},headers={'Access-Control-Allow-Origin':'*'})
            if request.method=='OPTIONS':
                return route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'content-type'})
            events.append({'externo_interceptado':True})
            route.abort()
        ctx.route('**/*',local)
        page=ctx.new_page()
        page.set_default_timeout(6500)
        page.clock.install()
        page.goto((repo/'release/PBIS.html').as_uri(),wait_until='networkidle')
        page.locator('#choose-tutor').click()
        user,pwd=pack['users'][1]
        page.locator('#username').fill(user)
        page.locator('#password').fill(pwd)
        page.locator('#login-terms').check()
        page.locator('#tutor-project').set_input_files({'name':'prueba.pbis','mimeType':'application/octet-stream','buffer':pack['proj'].encode()})
        page.locator('#login-form button[type=submit]').click()
        page.locator('#tab-roster:enabled').click()
        page.locator('.roster-table tbody tr').first.wait_for()
        before={'filas':page.locator('.roster-table tbody tr').count(),'admin_visible':page.locator('#admin-project').is_visible(),'centro_visible':page.locator('#tab-center').is_visible(),'externas_al_abrir':len(events)}
        if case in ('borrador','fallo','confirmado'):
            page.locator('[data-app-feedback=roster]').click()
            page.locator('#feedback-comment').fill('Revisión de la interfaz de ejemplo.')
            if case!='borrador':page.locator('#feedback-send').click()
            page.locator('#feedback-close').click()
        if case=='cierre_manual':page.locator('#logout').click()
        else:page.clock.fast_forward(16*60000)
        page.wait_for_timeout(800)
        result={**before,'lista_visible':page.locator('.roster-table').is_visible(),'acceso_visible':page.locator('#choose-coordinator').is_visible(),'aviso':page.locator('#close-status').is_visible(),'solicitudes_interceptadas':events}
        assert not result['lista_visible'] and result['acceso_visible']
        assert not before['admin_visible'] and before['filas']==3
        assert len(events)==int(case in ('fallo','confirmado'))
        assert all(e.get('sin_clave_ni_archivo') for e in events)
        info['sesiones'][case]=result
        print(case,result['lista_visible'],result['acceso_visible'],len(events),flush=True)
        ctx.close()
    browser.close()
(base/'test-results/sesiones.json').write_text(json.dumps(info,indent=2))
