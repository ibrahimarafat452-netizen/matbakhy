import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const PREFIX=process.argv[2]||'stove-after';
const FEW=['eg-037','eg-031','eg-126'];
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":3,"used":0,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.url.startsWith('/api/recipes/generate')){
  const recipes=FEW.map((id)=>({...JSON.parse(fs.readFileSync('/home/sandbox/loqma-int/public/library/dish/'+id+'.json','utf8')).recipe,matchStatus:'unknown'}));
  r.writeHead(200,{'content-type':'application/json'});
  return r.end(JSON.stringify({recipes,metadata:{model:'library',attempts:0,requestId:'probe',libraryExhausted:false},quota:{limit:3,used:1,remaining:2,resetAt:Date.now()+86400000}}));
}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4601);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:1.5,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');localStorage.setItem('matbakhy:meal:v1','lunch');});
  await pg.goto('http://localhost:4601/',{waitUntil:'networkidle'}); await pg.waitForTimeout(2500);
  for(let k=0;k<3;k++){ const sk=pg.locator('.skip').first(); if(await sk.count()){ try{ await sk.click({force:true,timeout:1500}); }catch{} await pg.waitForTimeout(500);} }
  console.log(w,"home url",pg.url()); const pl=pg.locator(".plank").nth(1); if(await pl.count()){try{await pl.click({force:true,timeout:2000});}catch(e){console.log("plank fail");}} await pg.waitForTimeout(1500); console.log(w,"after plank",pg.url());
  await pg.goto('http://localhost:4601/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(3000);
  for(const ing of ['فراخ','رز']){ const el=pg.getByText(ing,{exact:true}).first(); if(await el.count()){ await el.click({force:true,timeout:1500}); await pg.waitForTimeout(250);} }
  const go=pg.getByRole('button',{name:/كمّل|يلا/}).first(); if(await go.count()){ await go.click({force:true,timeout:2000}); }
  await pg.waitForTimeout(4000);
  console.log(w,'url',pg.url());
  await pg.screenshot({path:`/downloads/${PREFIX}-${w}.png`});
  const btn=pg.locator('.swapbtn').first();
  if(await btn.count()){ console.log(w,'swapbtn',(await btn.innerText()).trim(),JSON.stringify(await btn.boundingBox())); }
  await c.close();
}
await b.close(); srv.close();
