import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const ids=['wd-060','wd-078','eg-544','wd-079','eg-554','eg-565','eg-566','eg-572','gl-020','hm-022','hm-041','hm-043','wd-058','wd-059','hm-046','tb-034','tb-120','tb-124','tb-126','tb-001'];
const groups=[];for(let i=0;i<ids.length;i+=3)groups.push(ids.slice(i,i+3));
let cur=0;
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.url.startsWith('/api/recipes/generate')){const g=(id)=>({...JSON.parse(fs.readFileSync('/home/sandbox/loqma-int/public/library/dish/'+id+'.json','utf8')).recipe,matchStatus:'unknown'});const body={recipes:groups[cur].map(g),metadata:{model:'library',attempts:1,requestId:'x'},quota:{limit:3,remaining:3,used:0,resetAt:Date.now()+86400000}};r.writeHead(200,{'content-type':'application/json'});return r.end(JSON.stringify(body));}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4599);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [Number(process.argv[2])]){
 for(cur=0;cur<groups.length;cur++){
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:1.5,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');});
  await pg.goto('http://localhost:4599/',{waitUntil:'networkidle'}); await pg.waitForTimeout(3000);
  await pg.getByText('غداء',{exact:true}).first().click(); await pg.waitForTimeout(1500);
  await pg.getByText('فراخ',{exact:true}).first().click(); await pg.getByText('بطاطس',{exact:true}).first().click(); await pg.waitForTimeout(400);
  await pg.getByRole('button',{name:/كمّل/}).first().click(); await pg.waitForTimeout(1200);
  await pg.getByText('يلا نشوف هنعمل إيه').click(); await pg.waitForTimeout(4500);
  await pg.screenshot({path:`/downloads/art-${w}-${cur}.png`});
  await c.close();
 }
}
await b.close(); srv.close();
