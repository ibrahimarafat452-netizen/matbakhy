import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const PREFIX=process.argv[2]||'measure';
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
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4621);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const clickText=async(pg,src)=>pg.evaluate((s)=>{const rx=new RegExp(s);const all=[...document.querySelectorAll('button,a,[role=button]')];const el=all.find(b=>rx.test(b.innerText.trim()));if(el){el.click();return el.innerText.trim().slice(0,30);}return 'NONE:'+all.map(b=>b.innerText.trim().slice(0,12)).filter(Boolean).slice(-6).join('/');},src);
for(const w of [360,412]){
  const c=await b.newContext({viewport:{width:w,height:820},deviceScaleFactor:1.5,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');sessionStorage.setItem('matbakhy:world:meal','1');});
  await pg.goto('http://localhost:4621/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(1800);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  for(const ing of ['فراخ','رز']){ await pg.evaluate((n)=>{const el=[...document.querySelectorAll('button.ing')].find(b=>b.innerText.trim()===n); if(el) el.click();},ing); await pg.waitForTimeout(300); }
  console.log(w,'step1',await clickText(pg,'^كمّل')); await pg.waitForTimeout(1500);
  console.log(w,'sheet',(await pg.locator('body').innerText()).replace(/\n+/g,' | ').slice(-200));
  console.log(w,'step2',await clickText(pg,'يلا نشوف')); await pg.waitForTimeout(1200);
  console.log(w,'step3',await clickText(pg,'^(كمّل|شوف|يلا)')); 
  await pg.waitForTimeout(8000);
  console.log(w,'url',pg.url(),'swapbtn',await pg.locator('.swapbtn').count());
  console.log(w,'body',(await pg.locator('body').innerText()).replace(/\n+/g,' | ').slice(0,400));
  const info=await pg.evaluate(()=>{
    const R=(el)=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),right:Math.round(r.right),bottom:Math.round(r.bottom)};};
    const plate=document.querySelector('.plate'); const mascot=document.querySelector('.shamsoon');
    const p=R(plate), m=R(mascot);
    const overlap = p&&m ? !(p.right<=m.x||m.right<=p.x||p.bottom<=m.y||m.bottom<=p.y) : null;
    return {plate:p,mascot:m,overlap,plateZ:plate?getComputedStyle(plate).zIndex:null,platePos:plate?getComputedStyle(plate).position:null};
  });
  console.log(w,'STOVE',JSON.stringify(info));
  await pg.screenshot({path:`/downloads/stove-${PREFIX}-${w}.png`});
  await c.close();
}
await b.close(); srv.close();
