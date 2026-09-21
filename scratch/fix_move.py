import re

def fix_ts():
    # 1. Update shared/icons.ts
    with open('apps/web/src/app/shared/icons.ts', 'r', encoding='utf-8') as f:
        icons_ts = f.read()
    
    # We need to add LucideLayers and LucideZap to PROFILE_ICONS
    profile_match = re.search(r'export const PROFILE_ICONS = \[([^\]]+)\] as const;', icons_ts)
    if profile_match:
        profile_icons = profile_match.group(1)
        if 'LucideLayers' not in profile_icons:
            profile_icons += ',\n  LucideLayers'
        if 'LucideZap' not in profile_icons:
            profile_icons += ',\n  LucideZap'
        icons_ts = icons_ts.replace(profile_match.group(1), profile_icons)
        with open('apps/web/src/app/shared/icons.ts', 'w', encoding='utf-8') as f:
            f.write(icons_ts)
            
    # 2. Update profile.page.ts
    with open('apps/web/src/app/features/profile/profile.page.ts', 'r', encoding='utf-8') as f:
        profile_ts = f.read()
    
    # Let's see if leadershipKeys was added.
    if 'leadershipKeys' not in profile_ts:
        profile_ts = profile_ts.replace('export class ProfilePage implements OnInit {', "export class ProfilePage implements OnInit {\n  readonly leadershipKeys = ['home.lead1', 'home.lead2', 'home.lead3', 'home.lead4'] as const;\n  readonly leadershipIcons = ['award', 'user', 'layers', 'zap'] as const;\n")
        
    with open('apps/web/src/app/features/profile/profile.page.ts', 'w', encoding='utf-8') as f:
        f.write(profile_ts)

fix_ts()
