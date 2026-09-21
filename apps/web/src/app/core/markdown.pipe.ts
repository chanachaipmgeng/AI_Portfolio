import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

/** Escape HTML, then apply a small safe markdown subset for chat bubbles. */
export interface CiteSource {
  id: string;
  label: string;
}

const CITE_RE =
  /\((?:Project|Skill|Person|Technology|โปรเจกต์|ทักษะ|โปรไฟล์|เทคโนโลยี)\s*[:：]\s*([^)]+)\)/gi;

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function citeMarkers(html: string, sources: CiteSource[]): string {
  return html.replace(CITE_RE, (match, rawLabel: string) => {
    const needle = rawLabel.trim().toLowerCase();
    if (!needle) {
      return match;
    }
    const index = sources.findIndex((source) => {
      const label = source.label.trim().toLowerCase();
      return label === needle || label.includes(needle) || needle.includes(label);
    });
    if (index < 0) {
      return match;
    }
    const source = sources[index];
    return `<sup class="cite" data-source="${escapeAttr(source.id)}" tabindex="0" role="doc-noteref">[${index + 1}]</sup>`;
  });
}

export function renderSafeMarkdown(raw: string, sources?: CiteSource[] | null): string {
  const escaped = (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  let html = escaped;
  // Fenced code blocks
  html = html.replace(/```([\s\S]*?)```/g, (_m, code: string) => `<pre><code>${code.trim()}</code></pre>`);
  // Inline code
  html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // Bold then italic
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  // Links [label](https://...) — http(s) only
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener noreferrer" target="_blank">$1</a>');
  // Simple unordered lists
  html = html.replace(/(^|\n)((?:- .+(?:\n|$))+)/g, (_m, prefix: string, block: string) => {
    const items = block
      .trim()
      .split('\n')
      .map((line) => line.replace(/^- /, '').trim())
      .filter(Boolean)
      .map((item) => `<li>${item}</li>`)
      .join('');
    return `${prefix}<ul>${items}</ul>`;
  });
  // Paragraph breaks
  html = html.replace(/\n{2,}/g, '</p><p>');
  html = html.replace(/\n/g, '<br>');
  const marked = sources?.length ? citeMarkers(html, sources) : html;
  return `<p>${marked}</p>`;
}

@Pipe({ name: 'markdown', standalone: true, pure: true })
export class MarkdownPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(value: string | null | undefined, sources?: CiteSource[] | null): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(renderSafeMarkdown(value ?? '', sources));
  }
}
