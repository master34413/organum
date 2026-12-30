import {build} from 'vite';
import {writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
mkdirSync('.tmp',{recursive:true});
const path='.tmp/auditoria-dock.html';
const result=await build({configFile:false,logLevel:'error',build:{write:false,cssCodeSplit:false,lib:{entry:'scripts/dock-fixture.js',formats:['iife'],name:'Audit'}}});
const output=[result].flat()[0].output;
const code=output.find(x=>x.type==='chunk').code;
const css=output.find(x=>x.fileName.endsWith('.css')).source;
const doc='<!doctype html><meta charset="utf-8"><style>'+css+'</style><body><script>'+code+'</script>';
writeFileSync(path,`<!doctype html><meta charset="utf-8"><title>Organum · Auditoría del dock</title>
<h1>Organum · Pruebas del dock</h1>
<p>Datos locales de prueba. Los cambios de esta página no afectan a tu biblioteca.</p>
<nav style="position:sticky;top:0;background:white;padding:10px">
<a href="?data=demo">Ejemplo</a> · <a href="?data=worst">Caso extremo</a> · <a href="?data=empty">Vacío</a> · <a href="?data=one">Uno</a> · <a href="?data=many">1.000 enlaces</a></nav>
<script>
const data=new URLSearchParams(location.search).get('data')||'worst';
for(const [name,w,h] of [['Etiquetas',460,390],['Etiquetas',320,390],['Bandeja',500,550],['Bandeja',320,430],['Bandeja',720,400]]){
 const heading=document.createElement('h3'),f=document.createElement('iframe');
 heading.textContent=name+' · '+w+' px · '+data;
 f.title=heading.textContent;f.width=w;f.height=h;f.name=JSON.stringify({name,data});
 f.srcdoc=${JSON.stringify(doc).replaceAll('<','\\u003c')};
 const note=document.createElement('p');
 note.textContent=name==='Etiquetas'?'Corregido · El contador permite consultar y quitar etiquetas sin desplazar el campo.':'Prueba el buscador, los ajustes y el cierre. El nombre completo del destino aparece al pasar el cursor.';
 document.body.append(heading,note,f);
}
</script>`);
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage({viewport:{width:880,height:760}});
  page.setDefaultTimeout(4500);
  page.on('pageerror',err=>{throw err});
  for(const state of ['empty','one','many','demo','worst']){
  await page.goto(pathToFileURL(path).href+'?data='+state);
  await page.waitForFunction(()=>Array.from(frames).every(f=>f.document.querySelector('#organum-visual-dock,.tags-more')));
  if(state==='worst'){
    const narrow=page.frameLocator('iframe').nth(1);
    if(await narrow.locator('#add-tags').isVisible())await narrow.locator('#add-tags').click();
    const field=narrow.getByRole('textbox');
    await field.fill('Dis');
    await narrow.getByRole('option').last().click();
  }
  await page.screenshot({path:'.tmp/audit-'+state+'.png',fullPage:true});
  }
}finally{await browser.close()}
