# Phase 1 gate: every route at 360 and 1280 wide, RTL, no horizontal overflow. Needs dist/ built.
import subprocess,time,json,urllib.request,websocket,threading,http.server,os,functools,sys
D=os.path.join(os.path.dirname(__file__),'..','dist')
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=D,**k)
    def do_GET(s):
        p=s.path.split('?')[0]
        if not os.path.exists(os.path.join(D,p.lstrip('/'))) or p=='/': s.path='/index.html'
        super().do_GET()
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',4180),H);threading.Thread(target=srv.serve_forever,daemon=True).start()
ch=subprocess.Popen(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port=9334','--remote-allow-origins=*','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(2)
tabs=json.load(urllib.request.urlopen('http://localhost:9334/json'))
ws=websocket.create_connection([t for t in tabs if t['type']=='page'][0]['webSocketDebuggerUrl']);i=0
def cmd(m,**p):
    global i;i+=1;ws.send(json.dumps({'id':i,'method':m,'params':p}))
    while True:
        r=json.loads(ws.recv())
        if r.get('id')==i:return r.get('result',{})
routes=['/','/ingredients','/results','/recipe/x','/cook/x','/favorites','/history','/settings','/nope']
fails=0;os.makedirs('/tmp/rc',exist_ok=True)
js="JSON.stringify({sw:document.documentElement.scrollWidth,iw:innerWidth,dir:document.documentElement.dir,font:document.fonts.check('16px \"IBM Plex Sans Arabic\"'),text:document.body.innerText.length})"
for w in (360,1280):
    cmd('Emulation.setDeviceMetricsOverride',width=w,height=800,deviceScaleFactor=1,mobile=w<500)
    for r in routes:
        cmd('Page.navigate',url='http://127.0.0.1:4180'+r);time.sleep(1.2)
        v=json.loads(cmd('Runtime.evaluate',expression=js)['result']['value'])
        ok=v['sw']<=v['iw'] and v['dir']=='rtl' and v['text']>0
        fails+=0 if ok else 1
        print(('PASS' if ok else 'FAIL'),w,r,v)
        if r in ('/','/nope') or w==360 and r=='/settings':
            import base64;open(f'/tmp/rc/{w}{r.replace("/","_")}.png','wb').write(base64.b64decode(cmd('Page.captureScreenshot')['data']))
print('failures',fails);ch.kill()
sys.exit(1 if fails else 0)
