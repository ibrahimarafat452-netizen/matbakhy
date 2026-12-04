import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4614);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');});
  await pg.goto('http://localhost:4614/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(2500);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  await pg.waitForTimeout(500);
  const top=await pg.evaluate(()=>{
    const R=(el)=>{const r=el.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),Math.round(r.bottom)];};
    const plate=[...document.querySelectorAll('.plate')].map(el=>({t:el.innerText.trim().slice(0,40),r:R(el),pos:getComputedStyle(el).position}));
    const close=[...document.querySelectorAll('button,[role=button]')].map(el=>({t:(el.innerText||el.getAttribute('aria-label')||'').trim().slice(0,16),c:String(el.className).slice(0,20),r:R(el)})).filter(o=>/اقفل|إغلاق|✕|×|close/i.test(o.t+o.c));
    return {plate, close, vh:innerHeight};
  });
  console.log(w,'top',JSON.stringify(top));
  await pg.screenshot({path:`/downloads/fridge-${w}.png`});
  const bot=await pg.evaluate(()=>{
    const sc=[...document.querySelectorAll('*')].find(el=>el.scrollHeight>el.clientHeight+40&&el.clientHeight>300);
    if(sc) sc.scrollTop=sc.scrollHeight; else window.scrollTo(0,document.body.scrollHeight);
    return sc?{cls:String(sc.className).slice(0,30),sh:sc.scrollHeight,ch:sc.clientHeight,st:sc.scrollTop}:{win:document.documentElement.scrollHeight};
  });
  await pg.waitForTimeout(900);
  const after=await pg.evaluate(()=>{
    const R=(el)=>{const r=el.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),Math.round(r.bottom)];};
    const plate=[...document.querySelectorAll('.plate')].map(el=>R(el));
    const ings=[...document.querySelectorAll('.ing')].map(el=>({t:el.innerText.trim(),b:Math.round(el.getBoundingClientRect().bottom),y:Math.round(el.getBoundingClientRect().y)})).filter(o=>o.b>600);
    return {plate, ings};
  });
  console.log(w,'bottom',JSON.stringify(bot),JSON.stringify(after));
  await pg.screenshot({path:`/downloads/fridge-bottom-${w}.png`});
  await c.close();
}
await b.close(); srv.close();
