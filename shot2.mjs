import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4599);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');});
  await pg.goto('http://localhost:4599/',{waitUntil:'networkidle'}); await pg.waitForTimeout(4000);
  await pg.screenshot({path:`/downloads/shot-home-${w}.png`});
  console.log(w,'home text:',(await pg.locator('body').innerText()).slice(0,200).replace(/\n/g,' | '));
  await pg.goto('http://localhost:4599/cook/eg-573',{waitUntil:'networkidle'}); await pg.waitForTimeout(2500);
  await pg.screenshot({path:`/downloads/shot-cook-${w}.png`});
  console.log(w,'cook text:',(await pg.locator('body').innerText()).slice(0,200).replace(/\n/g,' | '));
  await c.close();
}
await b.close(); srv.close();
