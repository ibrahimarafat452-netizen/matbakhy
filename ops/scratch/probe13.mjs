import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4608);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');});
  await pg.goto('http://localhost:4608/',{waitUntil:'networkidle'}); await pg.waitForTimeout(2500);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  await pg.waitForTimeout(800);
  const info=await pg.evaluate(()=>{
    const out=[];
    for(const el of document.querySelectorAll('*')){
      const t=(el.textContent||'').trim();
      if(!t.includes('إبراهيم عرفات')) continue;
      if(el.children.length>0) continue;
      const cs=getComputedStyle(el); const r=el.getBoundingClientRect();
      out.push({cls:el.className, tag:el.tagName, text:t, rect:{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}, scrollW:el.scrollWidth, clientW:el.clientWidth, font:cs.fontSize, overflow:cs.overflow, white:cs.whiteSpace, vw:innerWidth, vh:innerHeight, clippedLeft:r.x<0, clippedRight:r.right>innerWidth, clippedBottom:r.bottom>innerHeight});
    }
    const pills=[...document.querySelectorAll('button')].filter(b=>/ثبّت/.test(b.innerText)).map(b=>{const r=b.getBoundingClientRect();return {cls:b.className,rect:{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};});
    const board=[...document.querySelectorAll('.plank')].map(b=>b.innerText.trim());
    return {credit:out, installPills:pills, board, vw:innerWidth, vh:innerHeight};
  });
  console.log(w, JSON.stringify(info));
  await pg.screenshot({path:`/downloads/board-${w}.png`});
  await c.close();
}
await b.close(); srv.close();
