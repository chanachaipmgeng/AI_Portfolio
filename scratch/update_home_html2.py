with open("apps/web/src/app/features/home/home.page.html", "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace('<div class="jarvis-intro" role="dialog"', '<div class="jarvis-intro" [class.shrinking]="isShrinking()" role="dialog"')

with open("apps/web/src/app/features/home/home.page.html", "w", encoding="utf-8") as f:
    f.write(content)
