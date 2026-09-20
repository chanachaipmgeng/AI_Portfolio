with open("apps/web/public/resume.html", "r", encoding="utf-8") as f:
    content = f.read()

import re

# Add CSS for 2-column grid
css = """
      .resume-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 2rem;
      }
      @media (min-width: 768px) {
        .resume-grid {
          grid-template-columns: 240px 1fr;
          gap: 3rem;
        }
      }
      .resume-sidebar h2 { margin-top: 0; }
"""
content = content.replace("    </style>", css + "    </style>")

new_html = """
      <hr />
      
      <div class="resume-grid">
        <div class="resume-sidebar">
          <h2>Professional summary</h2>
          <div id="summary"></div>

          <h2>Skills</h2>
          <div class="stack">
            <p>
              <strong>Frontend:</strong> Angular, Signals, Nx, ECharts, Ionic, Tailwind, RxJS
            </p>
            <p>
              <strong>Backend:</strong> Python, FastAPI, Java, Spring Boot, Node.js, PostgreSQL, Neo4j
            </p>
            <p>
              <strong>AI & Vision:</strong> GraphRAG, OpenCV, YOLO, InsightFace, MediaPipe, Gemini
            </p>
            <p>
              <strong>DevOps:</strong> Docker, Nginx, Jenkins, GitHub Actions, Playwright
            </p>
          </div>

          <h2>Languages</h2>
          <ul id="languages"></ul>

          <h2>Education</h2>
          <div id="education"></div>

          <h2>Certifications</h2>
          <ul id="certifications"></ul>

          <h2>Contact</h2>
          <p id="contact"></p>
        </div>
        
        <div class="resume-main">
          <h2>Experience</h2>
          <div id="experience"></div>

          <h2>Selected impact</h2>
          <ul id="impact"></ul>
        </div>
      </div>
"""

# The resume HTML might differ slightly in whitespaces. Let's do a regex search between <hr /> and </main>
match = re.search(r'<h2>Professional summary</h2>(.*?)</div>\s*</main>', content, re.DOTALL)
if match:
    content = content[:match.start()] + new_html.replace("<hr />", "") + "        </div>\n      </main>" + content[match.end():]
    with open("apps/web/public/resume.html", "w", encoding="utf-8") as f:
        f.write(content)
    print("Replaced!")
else:
    print("Match failed")
