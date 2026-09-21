from pathlib import Path

path = Path(r"D:\Project\myProject\AI_Portfolio\apps\web\src\app\features\home\home.page.html")
text = path.read_text(encoding="utf-8")

arch_start = text.index('<section id="architecture"')
work_start = text.index('<section id="work"')
profile_start = text.index('<section id="profile"')
ask_start = text.index('<section id="ask-ai"')
contact_start = text.index('<section id="contact"')

before = text[:arch_start]
arch = text[arch_start:work_start]
work = text[work_start:profile_start]
profile = text[profile_start:ask_start]
ask = text[ask_start:contact_start]

rest = text[contact_start:]
depth = 0
i = 0
end = None
while i < len(rest):
    if rest.startswith("<section", i):
        depth += 1
        i += 8
        continue
    if rest.startswith("</section>", i):
        depth -= 1
        i += 10
        if depth == 0:
            end = i
            break
        continue
    i += 1

after = rest[end:].lstrip("\n") if end else ""
new = before + work + "\n\n" + arch + profile + ask + after
path.write_text(new, encoding="utf-8")
print("ok", "work before arch", new.index('<section id="work"') < new.index('<section id="architecture"'))
print("contact gone", '<section id="contact"' not in new)
