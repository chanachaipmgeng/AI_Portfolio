"""One-off audit of seed case studies."""
import re
from pathlib import Path

text = Path("apps/api/app/persistence/postgres/seed.py").read_text(encoding="utf-8")
parts = text.split("await _ensure_project(")[1:]


def extract_paren_string(part: str, field: str) -> tuple[int, str]:
    marker = f"{field}="
    idx = part.find(marker)
    if idx < 0:
        return 0, ""
    rest = part[idx + len(marker) :].lstrip()
    if not rest.startswith("("):
        m = re.match(r'"([^"]*)"', rest)
        if m:
            s = m.group(1)
            return len(s), s[:100]
        return 0, ""
    if rest[1:2] != '"':
        return 0, ""
    i = 2
    chunks = []
    while i < len(rest):
        if rest[i] == "\\":
            i += 2
            continue
        if rest[i] == '"':
            j = i + 1
            while j < len(rest) and rest[j] in " \t":
                j += 1
            if j < len(rest) and rest[j] == ")":
                chunks.append(rest[2:i])
                return len("".join(chunks)), "".join(chunks)[:120]
            if j < len(rest) and rest[j] == ",":
                chunks.append(rest[2:i])
                i = j + 1
                rest = rest[i:].lstrip()
                if not rest.startswith('"'):
                    break
                i = 1
                continue
        i += 1
    return 0, ""


def count_list_items(part: str, field: str) -> int:
    m = re.search(rf"{field}=\s*\[(.*?)\],\s*\n", part, re.S)
    if not m:
        return 0
    block = m.group(1)
    if field == "skill_slugs":
        return len(re.findall(r'"[a-z0-9-]+"', block))
    return block.count("{")


for part in parts:
    slug_m = re.search(r'slug="([^"]+)"', part[:400])
    if not slug_m:
        continue
    slug = slug_m.group(1)
    featured_false = re.search(r"featured=False", part[:1200])
    fr = re.search(r"featured_rank=(\d+)", part[:1200])
    cover = re.search(r'cover_image_url="([^"]*)"', part)
    preview = re.search(r'preview_video_url="([^"]*)"', part)
    cat = re.search(r'category="([^"]*)"', part)
    client = re.search(r'client="([^"]*)"', part)
    period = re.search(r'period="([^"]*)"', part)

    print(
        slug,
        "| metrics:",
        count_list_items(part, "quantified_results"),
        "| artifacts:",
        count_list_items(part, "artifacts"),
        "| gallery:",
        count_list_items(part, "gallery"),
        "| skills:",
        count_list_items(part, "skill_slugs"),
        "| featured:",
        not featured_false,
        fr.group(1) if fr else "-",
        "| cat:",
        cat.group(1) if cat else "?",
        "| client:",
        (client.group(1)[:40] + "...") if client and len(client.group(1)) > 40 else (client.group(1) if client else "?"),
        "| period:",
        period.group(1) if period else "?",
        "| cover:",
        "Y" if cover and cover.group(1) else "N",
        "| preview:",
        "Y" if preview and preview.group(1) else "N",
    )
    for f in (
        "summary",
        "business_impact",
        "problem_context",
        "role_scope",
        "methodology",
        "lessons_learned",
    ):
        n, preview_text = extract_paren_string(part, f)
        weak = "WEAK" if n < 120 else "ok"
        if f == "business_impact" and n < 80:
            weak = "WEAK"
        print(f"  {f}: {n} chars [{weak}]")
