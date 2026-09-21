with open("e2e/tests/chat-flow.spec.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re

# `await page.goto('/chat');`
# `await expect(page.getByRole('heading', { name: /Chat with my experience/i })).toBeVisible();`
content = content.replace("    await page.goto('/chat');\n    await expect(page.getByRole('heading', { name: /Chat with my experience/i })).toBeVisible();", "    await page.goto('/');\n    await page.locator('.ask-ai-launch').click();\n    await expect(page.getByRole('heading', { name: /Ask AI/i })).toBeVisible();")

# `await expect(page.getByRole('heading', { name: /แชทกับประสบการณ์|Chat with my experience/i })).toBeVisible();`
content = content.replace("    await expect(page.getByRole('heading', { name: /แชทกับประสบการณ์|Chat with my experience/i })).toBeVisible();", "    await page.locator('.ask-ai-launch').click();\n    await expect(page.getByRole('heading', { name: /ถาม AI|Ask AI/i })).toBeVisible();")

content = content.replace("await page.goto('/chat');", "await page.goto('/');")

with open("e2e/tests/chat-flow.spec.ts", "w", encoding="utf-8") as f:
    f.write(content)
