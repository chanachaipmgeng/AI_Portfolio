with open("apps/web/src/app/features/graph-workspace/graph-workspace.page.ts", "r", encoding="utf-8") as f:
    content = f.read()

import re
content = re.sub(r'import \{ GraphService, GraphNode, GraphEdge \} from \'./graph.service\';', 'import { GraphService, GraphNode, GraphEdge } from \'./graph.service\';\nimport { ChatSessionService } from \'../../core/chat-session.service\';', content)

content = re.sub(r'  private readonly graphService = inject\(GraphService\);\n', '  private readonly graphService = inject(GraphService);\n  private readonly chatSession = inject(ChatSessionService);\n', content)

new_method = """  askAbout(event: Event, label: string, type: string): void {
    event.preventDefault();
    const q = this.locale.t('graph.askAboutQ', { label, type });
    this.chatSession.openDock();
    this.chatSession.question.set(q);
    void this.chatSession.ask();
  }

  ngOnInit(): void {"""
content = re.sub(r'  ngOnInit\(\): void \{', new_method, content)

with open("apps/web/src/app/features/graph-workspace/graph-workspace.page.ts", "w", encoding="utf-8") as f:
    f.write(content)
