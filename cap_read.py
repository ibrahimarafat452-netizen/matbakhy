import json, urllib.request
T = open('/home/sandbox/.vault/cloudflare-api-token-53538d/password').read().strip()
ACC = 'd6a3743e50da5ad2035ca05fbd449d4e'
for proj in ['matbakhy', 'matbakhy-staging']:
    req = urllib.request.Request(f'https://api.cloudflare.com/client/v4/accounts/{ACC}/pages/projects/{proj}', headers={'Authorization': f'Bearer {T}'})
    d = json.load(urllib.request.urlopen(req, timeout=20))
    ev = ((d['result'].get('deployment_configs') or {}).get('production') or {}).get('env_vars') or {}
    print(proj, {k: (ev.get(k) or {}).get('value') for k in ['GLOBAL_DAILY_CAP', 'GLOBAL_EXTRAS_CAP', 'QUOTA_PER_DAY', 'EV_DAILY_WRITE_CAP', 'DISH_AI_ENABLED', 'EV_ENABLED'] if k in ev})
