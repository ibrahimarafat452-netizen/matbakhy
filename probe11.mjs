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
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4606);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:820},deviceScaleFactor:1.5,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');sessionStorage.setItem('matbakhy:world:meal','1');});
  await pg.goto('http://localhost:4606/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(2000);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  for(const ing of ['فراخ','رز']){
    await pg.evaluate((name)=>{const el=[...document.querySelectorAll('button.ing')].find(b=>b.innerText.trim()===name); if(el) el.click();},ing);
    await pg.waitForTimeout(350);
  }
  const clicked=await pg.evaluate(()=>{const all=[...document.querySelectorAll('button,a,[role=button]')];const cand=all.filter(b=>/كمّل|يلا|شوف|اطبخ|مختار/.test(b.innerText));const el=cand.find(b=>/مختار/.test(b.innerText))||cand[0];if(el){el.click();return el.tagName+':'+el.className+':'+el.innerText.trim().slice(0,30);}return 'none:'+all.map(b=>b.innerText.trim().slice(0,14)).filter(Boolean).slice(-8).join('/');});
  console.log(w,'clicked',clicked);
  await pg.waitForTimeout(7000);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  console.log(w,'url',pg.url());
  console.log(w,'swapbtn',await pg.locator('.swapbtn').count());
  console.log(w,'body',(await pg.locator('body').innerText()).replace(/\n+/g,' | ').slice(0,420));
  await pg.screenshot({path:`/downloads/${PREFIX}-${w}.png`});
  await pg.screenshot({path:`/downloads/${PREFIX}-${w}-full.png`,fullPage:true});
  await c.close();
}
await b.close(); srv.close();
