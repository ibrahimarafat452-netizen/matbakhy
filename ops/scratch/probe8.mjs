import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4603);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const c=await b.newContext({viewport:{width:360,height:800},deviceScaleFactor:1,locale:'ar-EG'});
const pg=await c.newPage();
await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');sessionStorage.setItem('matbakhy:world:meal','1');});
await pg.goto('http://localhost:4603/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(2500);
console.log('URL',pg.url());
console.log('TEXT',(await pg.locator('body').innerText()).replace(/\n+/g,' | ').slice(0,500));
const btns=await pg.locator('button,[role=radio]').evaluateAll(els=>els.map(e=>({t:(e.innerText||'').trim().slice(0,25),r:e.getAttribute('role'),c:e.className.slice(0,30)})).slice(0,25));
console.log(JSON.stringify(btns));
await b.close(); srv.close();
