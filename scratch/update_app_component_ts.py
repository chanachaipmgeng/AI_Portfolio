with open("apps/web/src/app/app.component.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re
content = re.sub(r'    return !path.startsWith\(\'/chat\'\) && !path.startsWith\(\'/admin\'\) && !path.startsWith\(\'/graph\'\);', '    return !path.startsWith(\'/admin\') && !path.startsWith(\'/graph\');', content)

with open("apps/web/src/app/app.component.ts", "w", encoding="utf-8") as f:
    f.write(content)
