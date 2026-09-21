import re

def move_ts():
    # 1. home.page.ts
    with open('apps/web/src/app/features/home/home.page.ts', 'r', encoding='utf-8') as f:
        home_ts = f.read()
    
    # Remove leadership properties
    home_ts = re.sub(r"  readonly leadershipKeys = \['home\.lead1', 'home\.lead2', 'home\.lead3', 'home\.lead4'\] as const;\n", '', home_ts)
    home_ts = re.sub(r"  readonly leadershipIcons = \['award', 'user', 'layers', 'zap'\] as const;\n", '', home_ts)
    
    # Remove unused icons: LucideAward, LucideUser, LucideLayers, LucideZap
    home_ts = re.sub(r'LucideAward,\s*', '', home_ts)
    home_ts = re.sub(r'LucideUser,\s*', '', home_ts)
    home_ts = re.sub(r'LucideLayers,\s*', '', home_ts)
    home_ts = re.sub(r'LucideZap,\s*', '', home_ts)
    
    with open('apps/web/src/app/features/home/home.page.ts', 'w', encoding='utf-8') as f:
        f.write(home_ts)
        
    # 2. profile.page.ts
    with open('apps/web/src/app/features/profile/profile.page.ts', 'r', encoding='utf-8') as f:
        profile_ts = f.read()
    
    # Add leadership properties inside class
    prop_str = """  readonly leadershipKeys = ['home.lead1', 'home.lead2', 'home.lead3', 'home.lead4'] as const;
  readonly leadershipIcons = ['award', 'user', 'layers', 'zap'] as const;\n"""
    profile_ts = profile_ts.replace('export class ProfilePage {', 'export class ProfilePage {\n' + prop_str)
    
    # Add icon imports
    # We find where lucide-angular imports are
    lucide_match = re.search(r"import\s+\{[^}]*\}\s+from\s+'lucide-angular';", profile_ts)
    if lucide_match:
        imports = lucide_match.group(0)
        new_imports = imports.replace('{', '{ LucideAward, LucideUser, LucideLayers, LucideZap,')
        profile_ts = profile_ts.replace(imports, new_imports)
        
        # Add to components imports
        comp_match = re.search(r'imports:\s*\[([^\]]+)\]', profile_ts)
        if comp_match:
            comp_imports = comp_match.group(1)
            profile_ts = profile_ts.replace(comp_imports, comp_imports + ', LucideAward, LucideUser, LucideLayers, LucideZap')
            
    with open('apps/web/src/app/features/profile/profile.page.ts', 'w', encoding='utf-8') as f:
        f.write(profile_ts)

move_ts()
