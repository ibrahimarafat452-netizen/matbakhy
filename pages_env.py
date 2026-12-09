import json, urllib.request
T = open('/home/sandbox/.vault/cloudflare-api-token-53538d/password').read().strip()
ACC = 'd6a3743e50da5ad2035ca05fbd449d4e'
for proj in ['matbakhy', 'matbakhy-staging']:
    req = urllib.request.Request(f'https://api.cloudflare.com/client/v4/accounts/{ACC}/pages/projects/{proj}', headers={'Authorization': f'Bearer {T}'})
    try:
        d = json.load(urllib.request.urlopen(req, timeout=20))
    except Exception as e:
        print(proj, 'ERROR', e); continue
    if not d.get('success'):
        print(proj, 'API', d.get('errors')); continue
    r = d['result']
    print('PROJECT', proj, 'subdomain', r.get('subdomain'), 'domains', r.get('domains'))
    for env in ['production', 'preview']:
        cfg = (r.get('deployment_configs') or {}).get(env) or {}
        ev = cfg.get('env_vars') or {}
        rows = sorted((k, (v.get('type') if isinstance(v, dict) else 'plain')) for k, v in ev.items())
        print(' ', env, 'vars:', [k for k, _ in rows], 'secrets:', [k for k, t in rows if t == 'secret'])
        print(' ', env, 'compat', cfg.get('compatibility_date'), 'build', bool(cfg.get('build_config')))
