import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
let calls=0;
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.url.startsWith('/api/recipes/generate')){r.writeHead(200,{'content-type':'application/json'});calls++; const b=JSON.parse(fs.readFileSync('/tmp/zd-'+(process.env.SET||'chickenrice')+'.json')); const cut=Math.floor(b.recipes.length/3)*3; b.recipes=calls===1?b.recipes.slice(0,cut):calls===2?b.recipes.slice(cut):[]; return r.end(JSON.stringify(b));}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4598);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const w=Number(process.argv[2]);
const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:1.5,locale:'ar-EG'});
const pg=await c.newPage();
await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');});
for(const id of ['eg-001','xx-999']){
 const c2=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:1.5,locale:'ar-EG'});
 const p2=await c2.newPage(); await p2.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');});
 await p2.goto('http://localhost:4598/d/'+id+'?src=share',{waitUntil:'networkidle'}); await p2.waitForTimeout(3500);
 console.log('URL',id,p2.url(),(await p2.innerText('body')).replace(/\s+/g,' ').slice(0,160));
 await p2.screenshot({path:`/downloads/dishlink-${id}-${w}.png`}); await c2.close();
}
await b.close(); srv.close();
