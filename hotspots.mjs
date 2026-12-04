import { chromium } from 'playwright';
import fs from 'node:fs';
const W=360,H=800,SCALE=1.5;
const AW=804,AH=1429;
const s=Math.max(W/AW,H/AH), ox=(AW*s-W)/2, oy=(AH*s-H)/2;
const px=(f)=>({left:f.x0*AW*s-ox, top:f.y0*AH*s-oy, width:(f.x1-f.x0)*AW*s, height:(f.y1-f.y0)*AH*s});
const STOVE={x0:.55,x1:.9,y0:.42,y1:.6}, TAGINE={x0:.60,x1:.88,y0:.45,y1:.59};
const art='file://'+process.cwd()+'/public/art/scene/kitchen-noor-2x.webp';
const box=(r,c)=>`<div style="position:absolute;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border:3px solid ${c};border-radius:10px;box-sizing:border-box"></div>`;
const tag=(left,top,c,label)=>`<div style="position:absolute;left:${left}px;top:${top}px;background:${c};color:#fff;font:700 13px/1.7 system-ui;padding:2px 8px;border-radius:6px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.4)">${label}</div>`;
const html=`<!doctype html><html dir="rtl" lang="ar"><body style="margin:0;width:${W}px;height:${H}px;overflow:hidden;position:relative;background:#000">
<img src="${art}" style="position:absolute;left:${-ox}px;top:${-oy}px;width:${AW*s}px;height:${AH*s}px">
${box(px(STOVE),'#1E7BD6')}
${box(px(TAGINE),'#D64545')}
${tag(8, px(STOVE).top + px(STOVE).height/2 - 14, '#1E7BD6', 'هنا بيفتح الأكل')}
${tag(8, px(TAGINE).top + px(TAGINE).height/2 + 16, '#D64545', 'هنا بيفتح المفاجأة')}
</body></html>`;
fs.writeFileSync('/tmp/hotspots.html', html);
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const c=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:SCALE,locale:'ar-EG'});
const p=await c.newPage();
await p.goto('file:///tmp/hotspots.html'); await p.waitForTimeout(1200);
await p.screenshot({path:'/downloads/hotspots-360.png'});
console.log('stove',JSON.stringify(px(STOVE)),'tagine',JSON.stringify(px(TAGINE)));
await b.close();
