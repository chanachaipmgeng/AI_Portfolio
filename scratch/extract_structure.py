import os
import re

files = [
    "apps/web/src/app/features/home/home.page.html",
    "apps/web/src/app/features/work/work.page.html",
    "apps/web/src/app/features/profile/profile.page.html",
    "apps/web/src/app/features/case-studies/case-study.page.html",
    "apps/web/src/app/features/vision/vision.page.html",
    "apps/web/src/app/features/graph-workspace/graph-workspace.page.html"
]

def extract_headings_and_sections(html):
    # Very basic regex to find sections, h1, h2, h3
    lines = html.split('\n')
    structure = []
    for line in lines:
        match = re.search(r'<(h[1-6]|section|header|footer).*?>(.*?)</\1>', line, re.IGNORECASE)
        if not match:
            # check multiline open tags
            match = re.search(r'<(h[1-6]|section)[^>]*>', line, re.IGNORECASE)
            if match:
                structure.append(match.group(0).strip())
        else:
            structure.append(match.group(0).strip())
    return structure

for f in files:
    print(f"\n--- {f} ---")
    if os.path.exists(f):
        with open(f, 'r', encoding='utf-8') as file:
            content = file.read()
            # print major structural elements
            for el in re.findall(r'<(?:h1|h2|h3|section)[^>]*>.*?(?:</(?:h1|h2|h3|section)>)?', content, re.DOTALL | re.IGNORECASE):
                # clean up for summary
                clean = re.sub(r'\s+', ' ', el)[:100]
                if '<section' in clean or '<h' in clean:
                    print(clean)
    else:
        print("Not found")
