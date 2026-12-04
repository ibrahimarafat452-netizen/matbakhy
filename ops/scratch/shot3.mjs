import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.url.startsWith('/api/recipes/generate')){const g=(id,ms,add)=>({...JSON.parse(fs.readFileSync('/home/sandbox/loqma-int/public/library/dish/'+id+'.json','utf8')).recipe,matchStatus:ms,...(add?{optionalAdditions:add}:{})});const body={recipes:[g('eg-037','unknown'),g('af-009','needs_small_addition',['خردل']),g('ar-009','needs_small_addition',['رز','باذنجان','بطاطا'])],metadata:{model:'library',attempts:1,requestId:'x'},quota:{limit:3,remaining:3,used:0,resetAt:Date.now()+86400000}};r.writeHead(200,{'content-type':'application/json'});return r.end(JSON.stringify(body));}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4599);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const w=360;
const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2,locale:'ar-EG'});
const pg=await c.newPage();
pg.on('request',r=>{if(r.url().includes('/api/'))console.log('API',r.method(),r.url())});
await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');});
await pg.goto('http://localhost:4599/',{waitUntil:'networkidle'}); await pg.waitForTimeout(3500);
await pg.getByText('غداء',{exact:true}).first().click(); await pg.waitForTimeout(2500);
await pg.screenshot({path:`/downloads/shot-fridge-${w}.png`});
console.log((await pg.locator('body').innerText()).slice(0,300).replace(/\n/g,' | '));
await pg.getByText('فراخ',{exact:true}).first().click(); await pg.getByText('بطاطس',{exact:true}).first().click(); await pg.waitForTimeout(600);
await pg.screenshot({path:`/downloads/shot-fridge-picked-${w}.png`});
const btn=pg.getByRole('button',{name:/كمّل|كمل|ابدأ|ورّيني/}).first(); console.log('btn',await btn.count(), await btn.innerText().catch(()=>''));
await btn.click(); await pg.waitForTimeout(4000);
await pg.screenshot({path:`/downloads/shot-after-${w}.png`});
console.log('AFTER url',pg.url());
const snap=async(n)=>{await pg.waitForTimeout(1800);await pg.screenshot({path:`/downloads/shot-${n}-${w}.png`});console.log(n,pg.url(),(await pg.locator('body').innerText()).replace(/\n/g,' | ').slice(60,420));};
await pg.getByText('يلا نشوف هنعمل إيه').click(); await pg.waitForTimeout(4000); await snap('results');
await pg.locator('button.pothit').first().click({force:true,timeout:8000}); await pg.waitForTimeout(1500); await snap('pick');
for(const t of ['افتح','الوصفة','اختار','هنطبخ','يلا نطبخ','ابدأ']){const x=pg.getByRole('button',{name:new RegExp(t)}).first(); if(await x.count()){console.log('click',t);await x.click().catch(()=>{});await pg.waitForTimeout(2000);break;}}
await snap('detail');
const links=await pg.getByRole('button').allInnerTexts(); console.log('BTNS',links.join(' / ').slice(0,300));
await b.close(); srv.close();