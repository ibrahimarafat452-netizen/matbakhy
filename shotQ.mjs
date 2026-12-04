import { chromium } from 'playwright';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const w=Number(process.argv[2]||360);
const c=await b.newContext({viewport:{width:w,height:820},deviceScaleFactor:2,locale:'ar-EG'});
const pg=await c.newPage();
await pg.addInitScript(()=>{localStorage.setItem('matbakhy:opening:v1','1');localStorage.setItem('matbakhy:world:intro:v1','1');sessionStorage.setItem('matbakhy:world:meal','1');});
// 1. cold /cook/<id> load (QA 3 #1)
await pg.goto('https://fcf4c217.matbakhy.pages.dev/cook/eg-028',{waitUntil:'load',timeout:60000}); await pg.waitForTimeout(6000);
console.log('cook-title', await pg.evaluate(()=>document.body.innerText.slice(0,120).replace(/\n/g,'|')));
await pg.screenshot({path:`/downloads/q-cook-${w}.png`});
// 2. fageny reveal (QA 3 #2/#4)
await pg.goto('https://fcf4c217.matbakhy.pages.dev/fageny',{waitUntil:'load',timeout:60000}); await pg.waitForTimeout(4000);
await pg.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/افتح/.test(x.innerText)); b&&b.click();});
await pg.waitForTimeout(14000);
await pg.screenshot({path:`/downloads/q-fageny-${w}.png`});
console.log('fageny', await pg.evaluate(()=>document.body.innerText.slice(0,200).replace(/\n/g,'|')));
await b.close();
