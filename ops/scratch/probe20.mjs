import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4615);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');});
  await pg.goto('http://localhost:4615/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(2200);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  const i1=await pg.evaluate(()=>{try{const el=[...document.querySelectorAll('button.ing')].find(b=>b.innerText.trim()==='فراخ'); if(!el) return 'no-ing'; el.click(); return 'ok';}catch(e){return 'ERR '+String(e);}});
  console.log(w,'ing',i1);
  await pg.waitForTimeout(400);
  const t=await pg.evaluate(()=>{try{const el=[...document.querySelectorAll('button')].find(b=>/^كمّل/.test(b.innerText.trim())); if(!el) return 'NONE'; el.click(); return el.innerText.trim();}catch(e){return 'ERR '+String(e);}});
  await pg.waitForTimeout(1200);
  const info=await pg.evaluate(()=>{
    const R=(el)=>{const r=el.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),right:Math.round(r.right),bottom:Math.round(r.bottom)};};
    const plate=[...document.querySelectorAll('.plate')].map(el=>({t:el.innerText.trim().slice(0,30),r:R(el),z:getComputedStyle(el).zIndex,pos:getComputedStyle(el).position}));
    const close=[...document.querySelectorAll('button,[role=button]')].map(el=>({t:(el.innerText||el.getAttribute('aria-label')||'').trim().slice(0,10),c:String(el.className).slice(0,18),r:R(el),z:getComputedStyle(el).zIndex})).filter(o=>/✕|×|اقفل|إغلاق|close/i.test(o.t+o.c));
    const sheet=[...document.querySelectorAll('[class*=sheet],[role=dialog]')].map(el=>({c:String(el.className).slice(0,26),r:R(el),z:getComputedStyle(el).zIndex}));
    return {t, plate, close, sheet, vh:innerHeight};
  });
  console.log(w,JSON.stringify(info));
  await pg.screenshot({path:`/downloads/sheet-${w}.png`});
  await c.close();
}
await b.close(); srv.close();
