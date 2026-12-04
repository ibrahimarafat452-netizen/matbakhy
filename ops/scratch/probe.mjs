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
await pg.goto('http://localhost:4598/',{waitUntil:'networkidle'}); await pg.waitForTimeout(3000);
console.log('HOME',(await pg.innerText('body')).replace(/\s+/g,' ').slice(0,500));
await pg.screenshot({path:`/downloads/first-home-${w}.png`});
const set=process.env.SET||'chickenrice'; const picks=set==='potato'?['بطاطس']:set==='jambari'?['جمبري']:['فراخ','رز'];
await pg.getByText('غداء',{exact:true}).first().click(); await pg.waitForTimeout(1500);
await pg.screenshot({path:`/downloads/z-${set}-${w}-0-pick.png`});
for(const p of picks){await pg.getByText(p,{exact:true}).first().click();}
await pg.waitForTimeout(400);
await pg.getByRole('button',{name:/كمّل/}).first().click(); await pg.waitForTimeout(1500);
await pg.screenshot({path:`/downloads/z-${set}-${w}-1-prefs.png`});
await pg.getByText('يلا نشوف هنعمل إيه').click(); await pg.waitForTimeout(4500);
await pg.screenshot({path:`/downloads/z-${set}-${w}-2-top.png`});
for(let k=1;k<=6;k++){
 const t=(await pg.innerText('body')).replace(/\s+/g,' ');
 console.log('B'+k,t.slice(t.indexOf('↩')+0,t.indexOf('↩')+400));
 await pg.screenshot({path:`/downloads/z-${set}-${w}-batch${k}.png`});
 const sw=pg.getByText(/غيّرهم|كمان أكلات/).first(); if(!(await sw.count()))break;
 await sw.click({timeout:3000}).catch(()=>{}); await pg.waitForTimeout(1500);
}
await b.close(); srv.close();
