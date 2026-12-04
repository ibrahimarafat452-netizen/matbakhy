import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root='/home/sandbox/loqma-int/dist';
const FEW=['eg-037','eg-031','eg-126'];
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
let gen=0;
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
if(q.url.startsWith('/api/quota')){r.writeHead(200,{'content-type':'application/json'});return r.end('{"limit":3,"remaining":2,"used":1,"resetAt":'+(Date.now()+86400000)+'}');}
if(q.url.startsWith('/api/recipes/generate')){
  gen++;
  r.writeHead(200,{'content-type':'application/json'});
  if(gen===1){ const recipes=FEW.map((id)=>({...JSON.parse(fs.readFileSync('/home/sandbox/loqma-int/public/library/dish/'+id+'.json','utf8')).recipe,matchStatus:'unknown'}));
    return r.end(JSON.stringify({recipes,metadata:{model:'library',attempts:0,requestId:'probe',libraryExhausted:false},quota:{limit:3,used:1,remaining:2,resetAt:Date.now()+86400000}})); }
  return r.end(JSON.stringify({recipes:[],metadata:{model:'library',attempts:0,requestId:'probe',libraryExhausted:true},quota:{limit:3,used:1,remaining:2,resetAt:Date.now()+86400000}}));
}
if(q.method==='POST'){r.writeHead(200,{'content-type':'application/json'});return r.end('{"ok":true}');}
let f=path.join(root,p);if(p.startsWith('/library')&&!fs.existsSync(f)){f=path.join('/home/sandbox/loqma-int/public',p)}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(4631);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const clickText=async(pg,src)=>pg.evaluate((s)=>{const rx=new RegExp(s);const all=[...document.querySelectorAll('button,a,[role=button]')];const el=all.find(b=>rx.test(b.innerText.trim()));if(el){el.click();return el.innerText.trim().slice(0,30);}return 'NONE';},src);
for(const w of [360,412]){
  gen=0;
  const c=await b.newContext({viewport:{width:w,height:820},deviceScaleFactor:2,locale:'ar-EG'});
  const pg=await c.newPage();
  await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');sessionStorage.setItem('matbakhy:world:meal','1');});
  await pg.goto('http://localhost:4631/fridge',{waitUntil:'networkidle'}); await pg.waitForTimeout(1800);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  for(const ing of ['فراخ','رز']){ await pg.evaluate((n)=>{const el=[...document.querySelectorAll('button.ing')].find(b=>b.innerText.trim()===n); if(el) el.click();},ing); await pg.waitForTimeout(300); }
  await clickText(pg,'^كمّل'); await pg.waitForTimeout(1200);
  await clickText(pg,'يلا نشوف'); await pg.waitForTimeout(6000);
  await pg.evaluate(()=>{document.querySelectorAll('.intro').forEach(e=>e.remove());});
  const before=await pg.evaluate(()=>{const b=document.querySelector('.swapbtn'); const s=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/سندس هتعملها/.test(e.textContent||'')).length; return {swap:b?b.innerText.trim():null, sundus:s, url:location.pathname};});
  console.log(w,'FIRST',JSON.stringify(before));
  await pg.screenshot({path:`/downloads/sundus-${w}-first.png`});
  const pressed=await pg.evaluate(()=>{const b=document.querySelector('.swapbtn'); if(b){b.click();return b.innerText.trim();} return 'NONE';});
  await pg.waitForTimeout(5000);
  const after=await pg.evaluate(()=>{const R=(el)=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),right:Math.round(r.right),bottom:Math.round(r.bottom)};};
    const b=document.querySelector('.swapbtn'); const bu=document.querySelector('.bubble');
    const p=R(b), q=R(bu);
    const ov = p&&q ? !(p.right<=q.x||q.right<=p.x||p.bottom<=q.y||q.bottom<=p.y) : null;
    return {swap:b?b.innerText.trim():null, pill:p, bubble:q, overlap:ov, vh:innerHeight};});
  console.log(w,'pressed',pressed,'AFTER',JSON.stringify(after));
  await pg.screenshot({path:`/downloads/sundus-${w}-after.png`});
  await c.close();
}
await b.close(); srv.close();
