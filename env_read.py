import json, urllib.request, hashlib
T = open('/home/sandbox/.vault/cloudflare-api-token-53538d/password').read().strip()
ACC = 'd6a3743e50da5ad2035ca05fbd449d4e'
req = urllib.request.Request(f'https://api.cloudflare.com/client/v4/accounts/{ACC}/pages/projects/matbakhy', headers={'Authorization': f'Bearer {T}'})
d = json.load(urllib.request.urlopen(req, timeout=20))
ev = d['result']['deployment_configs']['production']['env_vars']
print('count', len(ev))
sus = []
for k, v in sorted(ev.items()):
    val = v.get('value') if isinstance(v, dict) else None
    typ = v.get('type') if isinstance(v, dict) else 'plain'
    if val is None: sus.append((k, 'no-value', typ)); continue
    if any(s in val.upper() for s in ['REDACT', '***', 'HIDDEN', 'MASK']): sus.append((k, 'looks-redacted', typ))
print('suspicious', sus)
print('provider keys present:', {k: (len(ev[k].get('value') or '')) for k in ['GROQ_API_KEY','CF_AI_TOKEN','GEMINI_API_KEY','OPENROUTER_API_KEY'] if k in ev})
print('caps', {k: ev[k]['value'] for k in ['GLOBAL_DAILY_CAP','GLOBAL_EXTRAS_CAP','DISH_AI_ENABLED','EV_ENABLED','FAIL_DAILY_CAP'] if k in ev})
json.dump(ev, open('/tmp/prod_env.json','w'))
print('saved snapshot /tmp/prod_env.json')
