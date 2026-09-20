with open("apps/web/src/app/features/home/home.page.ts", "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace("import { AuraOrbComponent } from '../../shared/aura-orb.component';", "import { AuraOrbComponent } from '../chat/aura-orb.component';")

with open("apps/web/src/app/features/home/home.page.ts", "w", encoding="utf-8") as f:
    f.write(content)
