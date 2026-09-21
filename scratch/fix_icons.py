import re

with open('apps/web/src/app/shared/icons.ts', 'r', encoding='utf-8') as f:
    icons_ts = f.read()

icons_ts = icons_ts.replace('LucideUser,\n,\n  LucideLayers', 'LucideUser,\n  LucideLayers')

with open('apps/web/src/app/shared/icons.ts', 'w', encoding='utf-8') as f:
    f.write(icons_ts)

