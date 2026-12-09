import json, sys, urllib.request
T = open('/home/sandbox/.vault/cloudflare-api-token-53538d/password').read().strip()
ACC = 'd6a3743e50da5ad2035ca05fbd449d4e'
proj = sys.argv[1]
req = urllib.request.Request(f'https://api.cloudflare.com/client/v4/accounts/{ACC}/pages/projects/{proj}', headers={'Authorization': f'Bearer {T}'})
d = json.load(urllib.request.urlopen(req, timeout=20))
ev = d['result']['deployment_configs']['production']['env_vars']
out = {k: {'t': v.get('type'), 'v': v.get('value')} for k, v in ev.items()}
json.dump(out, open(f'/tmp/env_{proj}.json', 'w'))
print(proj, 'count', len(out), 'secret_text', sum(1 for x in out.values() if x['t'] == 'secret_text'), 'plain', sum(1 for x in out.values() if x['t'] == 'plain_text'))
