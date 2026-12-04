import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const PREFIX=process.argv[2]||'stove-after';
const FEW=['eg-037','eg-031','eg-126'];
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.url.startsWith('/api/recipes/generate')){
  const recipes=FEW.map((id)=>({...JSON.parse(fs.readFileSync('/home/sandbox/loqma-int/public/library/dish/'+id+'.json','utf8')).recipe,matchStatus:'unknown'}));
  r.writeHead(200,{'content-type':'application/json'});
  return r.end(JSON.stringify({recipes,metadata:{model:'library',attempts:0,requestId:'probe',libraryExhausted:false},quota:{limit:3,used:1,remaining:2,resetAt:Date.now()+86400000}}));
}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4602);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:1.5,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');});
  await pg.goto('http://localhost:4602/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(2500);
  for(let k=0;k<3;k++){ const sk=pg.locator('.skip').first(); if(await sk.count()){ try{ await sk.click({force:true,timeout:1200}); }catch{} await pg.waitForTimeout(400);} }
  const lunch=pg.getByText('غداء',{exact:true}).first();
  if(await lunch.count()){ try{ await lunch.click({force:true,timeout:2000}); }catch(e){ console.log('lunch fail'); } }
  await pg.waitForTimeout(2500);
  console.log(w,'after meal',pg.url(),'picks',await pg.locator('[data-ing]').count());
  for(const ing of ['فراخ','رز']){ const el=pg.getByText(ing,{exact:true}).first(); if(await el.count()){ try{ await el.click({force:true,timeout:1500}); }catch(e){ console.log('ing fail',ing); } await pg.waitForTimeout(400);} else console.log(w,'missing ing',ing); }
  const go=pg.getByRole('button',{name:/كمّل/}).first(); if(await go.count()){ try{ await go.click({force:true,timeout:2000}); }catch(e){ console.log('go fail'); } } else console.log(w,'no kommel');
  await pg.waitForTimeout(5000);
  console.log(w,'url',pg.url());
  const btn=pg.locator('.swapbtn').first();
  if(await btn.count()){ console.log(w,'swapbtn',(await btn.innerText()).trim(),JSON.stringify(await btn.boundingBox())); }
  console.log(w,'sundus btn',await pg.getByText(/سندس/).count());
  await pg.screenshot({path:`/downloads/${PREFIX}-${w}.png`});
  await c.close();
}
await b.close(); srv.close();
