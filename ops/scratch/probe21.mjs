import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4616);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');});
  await pg.goto('http://localhost:4616/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(2200);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  await pg.waitForTimeout(400);
  const M=()=>pg.evaluate(()=>{
    const R=(el)=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),right:Math.round(r.right),bottom:Math.round(r.bottom)};};
    const plate=document.querySelector('.fridge-stage .plate')||document.querySelector('.plate');
    const mascot=document.querySelector('.shamsoon');
    const gs=document.querySelector('.gscroll');
    const p=R(plate), m=R(mascot);
    const overlap = p&&m ? !(p.right<=m.x||m.right<=p.x||p.bottom<=m.y||m.bottom<=p.y) : null;
    return {plate:p, mascot:m, overlap, plateZ:plate?getComputedStyle(plate).zIndex:null, platePos:plate?getComputedStyle(plate).position:null, mascotZ:mascot?getComputedStyle(mascot).zIndex:null, gscroll:gs?{sh:gs.scrollHeight,ch:gs.clientHeight,st:gs.scrollTop}:null};
  });
  console.log(w,'initial',JSON.stringify(await M()));
  await pg.evaluate(()=>{const gs=document.querySelector('.gscroll'); if(gs) gs.scrollTop=gs.scrollHeight;});
  await pg.waitForTimeout(700);
  console.log(w,'after-grid-scroll',JSON.stringify(await M()));
  await pg.screenshot({path:`/downloads/scroll-${w}.png`});
  await c.close();
}
await b.close(); srv.close();
