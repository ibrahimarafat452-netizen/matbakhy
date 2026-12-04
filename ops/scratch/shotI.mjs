import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');
r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4632);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:820},deviceScaleFactor:2,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');});
  await pg.goto('http://localhost:4632/',{waitUntil:'load'}); await pg.waitForTimeout(5000);
  console.log(w,'hots',JSON.stringify(await pg.evaluate(()=>[...document.querySelectorAll('.world .hot')].map(e=>{const r=e.getBoundingClientRect();return e.className.split(' ')[1]+':'+Math.round(r.left)+','+Math.round(r.width)}))));
  const l=pg.locator('[data-testid=dish-launch]'); if(await l.count()){await l.click(); await pg.waitForTimeout(800);
    console.log(w,'close at centre is', await pg.evaluate(()=>{const x=document.querySelector('[role=dialog] button'); const r=x.getBoundingClientRect(); const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return (t.closest('button')===x)+' install='+!!document.querySelector('.install-pill')}));
    await pg.screenshot({path:`/downloads/search-${w}.png`});}
  await pg.goto('http://localhost:4632/fridge',{waitUntil:'load'}); await pg.waitForTimeout(4000);
  await pg.evaluate(()=>{const b=[...document.querySelectorAll('button.meal')].find(x=>/غداء/.test(x.innerText)); if(b) b.click();}); await pg.waitForTimeout(2500);
  await pg.evaluate(()=>{const b=[...document.querySelectorAll('button.ing')].find(x=>x.innerText.trim()==='لبن'); b&&b.click(); b&&b.scrollIntoView({block:'center'});}); await pg.waitForTimeout(800);
  console.log(w,'stage',JSON.stringify(await pg.evaluate(()=>{const s=document.querySelector('.fridge-stage'); return [s.scrollLeft,s.scrollTop,s.scrollWidth,s.clientWidth]})));
  await pg.screenshot({path:`/downloads/stage-${w}.png`});
}
await b.close(); srv.close();
