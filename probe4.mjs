import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4599);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for (const w of [360,412]) {
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:1.5,locale:'ar-EG'});
  await c.grantPermissions(['clipboard-read','clipboard-write'],{origin:'http://localhost:4599'});
  const p=await c.newPage();
  await p.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');});
  await p.goto('http://localhost:4599/d/eg-001?src=share',{waitUntil:'networkidle'}); await p.waitForTimeout(3000);
  const shareBtn = p.locator('button[aria-label="شاركها"]');
  const n = await shareBtn.count();
  console.log(w,'url',p.url(),'shareButtons',n);
  await p.screenshot({path:`/downloads/share-cook-${w}.png`});
  if(n){ await shareBtn.first().click(); await p.waitForTimeout(800);
    const clip = await p.evaluate(() => navigator.clipboard.readText().catch((e) => 'ERR:' + e.message));
    console.log(w,'clipboard',clip);
    await p.screenshot({path:`/downloads/share-cook-${w}-after.png`}); }
  await c.close();
}
const c2=await b.newContext({viewport:{width:360,height:800},locale:'ar-EG'});
const p2=await c2.newPage(); await p2.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');});
await p2.goto('http://localhost:4599/cook/mock-koshari',{waitUntil:'networkidle'}); await p2.waitForTimeout(1500);
console.log('mock dish share buttons', await p2.locator('button[aria-label="شاركها"]').count(), p2.url());
await c2.close(); await b.close(); srv.close();
