with open("e2e/tests/smoke.spec.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Line 149: await page.goto('/chat');
content = content.replace("    await page.goto('/chat');", "    await page.goto('/');\n    await page.locator('.ask-ai-launch').click();")

# Line 213: await page.goto('/chat?q=' + encodeURIComponent('What is the portfolio stack?'));
content = content.replace("    await page.goto('/chat?q=' + encodeURIComponent('What is the portfolio stack?'));", "    await page.goto('/');\n    await page.locator('.ask-ai-launch').click();\n    await page.locator('#question').fill('What is the portfolio stack?');\n    await page.getByRole('button', { name: 'Ask', exact: true }).click();")

# Line 219: test('ask button opens the dock and keeps the thread on /chat', ...
content = content.replace("ask button opens the dock and keeps the thread on /chat", "ask button opens the dock and keeps the thread")
# Inside that test, the first navigation is await page.goto('/work') so we don't need to change /chat inside it, wait.
content = content.replace("    await expect(page).toHaveURL(/\\/chat/);", "    await expect(page.locator('#ask-dock')).toBeVisible();")

with open("e2e/tests/smoke.spec.ts", "w", encoding="utf-8") as f:
    f.write(content)
