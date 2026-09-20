with open("apps/web/src/app/shared/ask-dock.component.scss", "r", encoding="utf-8") as f:
    content = f.read()

import re
content = re.sub(r'@media \(prefers-reduced-motion: reduce\) \{[\s\S]*$', r'@media (prefers-reduced-motion: reduce) {\n  .ask-dock {\n    animation: none;\n  }\n}\n', content)

with open("apps/web/src/app/shared/ask-dock.component.scss", "w", encoding="utf-8") as f:
    f.write(content)
