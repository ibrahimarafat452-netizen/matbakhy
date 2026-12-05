import { chromium } from 'playwright';
const B='https://matbakhy.pages.dev';
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',ignoreDefaultArgs:true,args:['--no-sandbox','--headless=new','--remote-debugging-pipe','--no-first-run','--password-store=basic']});
const ctx=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
const p=await ctx.newPage();
await p.goto(B+'/fridge',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(5000);
for (const sel of ['button','[role=radio]','[role=button]']) { const t=await p.locator(sel).allTextContents(); console.log(sel, JSON.stringify(t.slice(0,30))); }
await p.screenshot({path:'/downloads/probe-fridge2.png'});
await b.close();
