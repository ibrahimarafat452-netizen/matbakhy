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
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4604);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:820},deviceScaleFactor:1.5,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');sessionStorage.setItem('matbakhy:world:meal','1');});
  await pg.goto('http://localhost:4604/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(2000);
  for(let k=0;k<3;k++){ try{ await pg.locator('.world').first().dispatchEvent('pointerdown'); }catch{} await pg.waitForTimeout(400); }
  console.log(w,'intro left',await pg.locator('.intro').count());
  for(const ing of ['فراخ','رز']){ const el=pg.locator('button.ing').filter({hasText:new RegExp('^'+ing+'$')}).first(); if(await el.count()){ await el.click(); await pg.waitForTimeout(300);} else console.log(w,'no ing',ing); }
  const texts=await pg.locator('button').evaluateAll(els=>els.map(e=>(e.innerText||'').trim()).filter(t=>t&&!/^(فراخ|رز)$/.test(t)).slice(0,40));
  console.log(w,'buttons',JSON.stringify(texts.slice(-14)));
  for(const name of [/كمّل/,/يلا/,/شوف/,/اطبخ/]){ const g=pg.getByRole('button',{name}).first(); if(await g.count()){ console.log(w,'clicking',String(name)); try{ await g.click({timeout:2500}); }catch(e){ console.log('clickfail'); } break; } }
  await pg.waitForTimeout(6000);
  console.log(w,'url',pg.url());
  const sb=pg.locator('.swapbtn').first();
  console.log(w,'swapbtn count',await pg.locator('.swapbtn').count(), sb? (await sb.count()? (await sb.innerText()).trim():''):'');
  console.log(w,'body',(await pg.locator('body').innerText()).replace(/\n+/g,' | ').slice(0,300));
  await pg.screenshot({path:`/downloads/${PREFIX}-${w}.png`});
  await c.close();
}
await b.close(); srv.close();
