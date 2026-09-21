import re

def move_leadership():
    # 1. Update home.page.html
    with open('apps/web/src/app/features/home/home.page.html', 'r', encoding='utf-8') as f:
        home_html = f.read()
    
    # Extract leadership section
    leadership_match = re.search(r'(<section id="leadership"[\s\S]*?</section>)', home_html)
    if leadership_match:
        leadership_html = leadership_match.group(1)
        # Remove from home_html
        home_html = home_html.replace(leadership_html, '')
        with open('apps/web/src/app/features/home/home.page.html', 'w', encoding='utf-8') as f:
            f.write(home_html)
            
        # 2. Update profile.page.html
        with open('apps/web/src/app/features/profile/profile.page.html', 'r', encoding='utf-8') as f:
            profile_html = f.read()
        
        # We need to insert leadership_html into profile.page.html
        # Where? Probably after the 'about' section or just before 'experience'
        # Let's insert it before the <section class="section" aria-labelledby="experience-heading" appReveal>
        
        # But first, we should fix the `leadershipIcons` and `leadershipKeys` references to point to profile page context
        # Wait, the icons are Lucide icons. We need to make sure they are imported in profile.page.ts!
        
        profile_html = profile_html.replace(
            '<section class="section" aria-labelledby="experience-heading" appReveal>',
            leadership_html + '\n\n  <section class="section" aria-labelledby="experience-heading" appReveal>'
        )
        with open('apps/web/src/app/features/profile/profile.page.html', 'w', encoding='utf-8') as f:
            f.write(profile_html)

def move_languages():
    # Move languages down in profile.page.html
    with open('apps/web/src/app/features/profile/profile.page.html', 'r', encoding='utf-8') as f:
        profile_html = f.read()
        
    lang_match = re.search(r'(@if \(displayProfile\(\)\.languages\.length\) \{[\s\S]*?\}\n  \})', profile_html)
    if lang_match:
        lang_html = lang_match.group(1)
        profile_html = profile_html.replace(lang_html, '')
        
        # Insert it after Certifications
        cert_match = re.search(r'(@if \(displayProfile\(\)\.certifications\?.length\) \{[\s\S]*?\}\n  \})', profile_html)
        if cert_match:
            profile_html = profile_html.replace(cert_match.group(1), cert_match.group(1) + '\n\n  ' + lang_html)
        with open('apps/web/src/app/features/profile/profile.page.html', 'w', encoding='utf-8') as f:
            f.write(profile_html)

move_leadership()
move_languages()
