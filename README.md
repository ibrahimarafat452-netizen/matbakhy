Backup of production deployment fd4bf668-b8fd-4955-b00c-731b2522bcdc (commit e4fc9db), taken 2026-12-04 12:26-12:31 EET.
site/ = the 863 manifest files pulled from https://matbakhy.pages.dev (read-only GET, 0.2s apart). index.html is the "/" response (the /index.html path redirects 308).
api/ = GET /api/health and GET /api/push/key responses only. No other routes were called.
Empty by design: icons/.gitkeep, images/.gitkeep.
