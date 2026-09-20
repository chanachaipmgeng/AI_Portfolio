with open("apps/web/src/app/features/graph-workspace/graph-workspace.page.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re

old_tooltip = r"""          tooltip: {
            formatter: (p: unknown) => {
              const params = p as { dataType\?: string; data\?: { id\?: string; name\?: string } };
              if (params.dataType !== 'node' || !params.data\?.id) {
                return '';
              }
              const node = this.nodes.find((n) => n.id === params.data!.id);
              if (!node) {
                return params.data.name \?\? '';
              }
              const community =
                node.community != null
                  \? `<br/>\$\{this.locale.t\('graph.community', { id: node.community }\)\}`
                  : '';
              return `<strong>\$\{node.label\}</strong><br/>\$\{node.type\}\$\{community\}`;
            },
          },"""

new_tooltip = """          tooltip: {
            backgroundColor: 'color-mix(in srgb, var(--panel) 75%, transparent)',
            borderColor: 'var(--accent)',
            borderWidth: 1,
            padding: 12,
            textStyle: { color: 'var(--brand)', fontSize: 13, fontFamily: 'system-ui, sans-serif' },
            extraCssText: 'backdrop-filter: blur(12px); border-radius: 0; clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px)); box-shadow: 0 4px 16px color-mix(in srgb, var(--accent) 25%, transparent);',
            formatter: (p: unknown) => {
              const params = p as { dataType?: string; data?: { id?: string; name?: string } };
              if (params.dataType !== 'node' || !params.data?.id) {
                return '';
              }
              const node = this.nodes.find((n) => n.id === params.data!.id);
              if (!node) {
                return params.data.name ?? '';
              }
              const community =
                node.community != null
                  ? `<br/><span style="color:var(--ink-muted);font-size:0.8em;text-transform:uppercase;letter-spacing:0.05em;margin-top:4px;display:block;">${this.locale.t('graph.community', { id: node.community })}</span>`
                  : '';
              return `<strong style="color:var(--accent);font-size:1.1em;letter-spacing:0.02em;">${node.label}</strong><br/><span style="color:var(--ink);">${node.type}</span>${community}`;
            },
          },"""

# Easiest is to use regex replacement with some leeway for whitespace
match = re.search(r'tooltip: \{\s*formatter: \(p: unknown\) => \{.*?\},', content, re.DOTALL)
if match:
    content = content[:match.start()] + new_tooltip.strip() + "," + content[match.end():]
    with open("apps/web/src/app/features/graph-workspace/graph-workspace.page.ts", "w", encoding="utf-8") as f:
        f.write(content)
    print("Replaced!")
else:
    print("Match failed")
