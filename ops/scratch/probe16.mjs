import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4611);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const c=await b.newContext({viewport:{width:360,height:800},deviceScaleFactor:2,locale:'ar-EG'});
const pg=await c.newPage();
await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');});
await pg.goto('http://localhost:4611/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(2500);
await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
const out=await pg.evaluate(()=>{
  const R=(el)=>{const r=el.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)];};
  const btns=[...document.querySelectorAll('button,a')].map(el=>({t:(el.innerText||el.getAttribute('aria-label')||'').trim().slice(0,18), c:String(el.className).slice(0,24), r:R(el)}));
  const cr=document.querySelector('.credit'); const anyP=[...document.querySelectorAll('.plank')].map(el=>({t:el.innerText.trim(),r:R(el)}));
  return {btns:btns.filter(o=>/plank|أي وقت/.test(o.c+o.t)), anyP, credit:cr?R(cr):null, vh:innerHeight, vw:innerWidth, docH:document.documentElement.scrollHeight};
});
console.log(JSON.stringify(out,null,0).slice(0,2200));
await b.close(); srv.close();
