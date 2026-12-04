import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4609);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');});
  await pg.goto('http://localhost:4609/',{waitUntil:'networkidle'}); await pg.waitForTimeout(2500);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  const fired=await pg.evaluate(()=>{try{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{};e.userChoice=Promise.resolve({outcome:'dismissed'});window.dispatchEvent(e);return true;}catch(err){return String(err);}});
  await pg.waitForTimeout(1200);
  const info=await pg.evaluate(()=>{
    const R=(el)=>{const r=el.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),r:Math.round(r.right),b:Math.round(r.bottom)};};
    const pill=[...document.querySelectorAll('button')].find(b=>/ثبّت/.test(b.innerText));
    const gear=document.querySelector('button[aria-label*="الإعدادات"], .gear, [class*=gear]');
    const closeish=[...document.querySelectorAll('button,[role=button]')].map(b=>({t:b.innerText.trim().slice(0,20),c:b.className,r:R(b)})).filter(o=>/اقفل|إغلاق|×|✕|close/i.test(o.t)||/close/i.test(String(o.c)));
    const credit=[...document.querySelectorAll('.credit')].map(R);
    const hint=[...document.querySelectorAll('[class*=install]')].map(el=>({c:el.className,r:R(el),t:el.innerText.trim().slice(0,40)}));
    return {fired, pill:pill?{r:R(pill),t:pill.innerText.trim(),c:pill.className}:null, gear:gear?R(gear):null, closeish, credit, hint, vw:innerWidth};
  });
  console.log(w, JSON.stringify(info));
  await pg.screenshot({path:`/downloads/pill-${w}.png`});
  await c.close();
}
await b.close(); srv.close();
