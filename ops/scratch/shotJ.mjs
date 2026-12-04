import { chromium } from 'playwright';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const w=Number(process.argv[2]||360);
const c=await b.newContext({viewport:{width:w,height:820},deviceScaleFactor:2,locale:'ar-EG'});
const pg=await c.newPage();
pg.on('response',async r=>{if(r.url().includes('/api/recipes/generate')){try{const j=JSON.parse(await r.text());console.log('GEN',r.status(),'keys',Object.keys(j).join(','),'recipes',(j.recipes||[]).length, JSON.stringify((j.recipes||[]).map(x=>[x.name,x.zone??x.readiness??x.missing])).slice(0,600), Object.keys(j.meta||{}).join(','))}catch(e){console.log('GEN',r.status())}}});
await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');sessionStorage.setItem('matbakhy:world:meal','1');});
await pg.goto('https://repair-merge-push-budget.matbakhy.pages.dev/fridge',{waitUntil:'load',timeout:60000}); await pg.waitForTimeout(5000);
await pg.evaluate(()=>{const b=[...document.querySelectorAll('button.meal')].find(x=>/غداء/.test(x.innerText)); if(b) b.click();}); await pg.waitForTimeout(2500);
for(const n of ['فراخ','رز']){await pg.evaluate((n)=>{const b=[...document.querySelectorAll('button.ing')].find(x=>x.innerText.trim()===n); b&&b.click();},n); await pg.waitForTimeout(500);}
await pg.screenshot({path:`/downloads/pv-picked-${w}.png`});
console.log(await pg.evaluate(()=>[...document.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().height>0).map(b=>b.innerText.trim().slice(0,25)).filter(Boolean).slice(-8)));
await pg.getByRole('button',{name:'كمّل'}).first().click({force:true}); await pg.waitForTimeout(1500); await pg.screenshot({path:`/downloads/pv-sheet-${w}.png`}); await pg.getByRole('button',{name:/يلا نشوف/}).first().click({force:true}); await pg.waitForTimeout(9000);
await pg.locator('.dish').first().click({force:true}); await pg.waitForTimeout(1500);
await pg.getByRole('button',{name:'المكونات'}).first().click({force:true}); await pg.waitForTimeout(800);
console.log('cta',await pg.evaluate(()=>{const g=document.querySelector('.sheet .go').getBoundingClientRect(); return [Math.round(g.top),Math.round(g.bottom),innerHeight]}));
await pg.screenshot({path:`/downloads/sheet-${w}.png`});
await b.close();
