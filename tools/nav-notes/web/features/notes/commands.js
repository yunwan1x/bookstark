import { esc } from '../../ui/dom.js';

export function looksLikeCommandOrPath(line) {
  const t = line.trim();
  if (!t || t.length > 400) return false;
  if (/^(\/[\w.@+-]|~\/|\\\\[A-Za-z0-9_.-]+\\|[A-Za-z]:\\)/.test(t)) return true;
  if (
    /^(ssh|scp|rsync|docker|docker-compose|curl|wget|git|ollama|kubectl|systemctl|nginx|caddy|python3?|pip3?|npm|pnpm|go|make|tar|chmod|chown|find|grep|tmux|screen|vllm)\s+/i.test(
      t,
    )
  )
    return true;
  if (/^([*\d/, -]+\s+){4}[*\d/,-]+\s+\S+/.test(t)) return true; // cron line
  if (/^[a-zA-Z0-9_.-]+:\/[\w./@-]+/.test(t)) return true; // host:/path
  return false;
}

function renderRichTextLine(line) {
  // Handle inline backticks, URLs, and #tags safely
  const parts = line.split(/(`[^`\n]+`)/g);
  let out = '';
  for (const part of parts) {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      const inner = part.slice(1, -1);
      out +=
        '<span class="code-chip-row" style="margin:4px 0;"><code>' +
        esc(inner) +
        '</code><button type="button" class="copy-btn" data-copy="' +
        esc(inner) +
        '">复制</button></span>';
    } else {
      // Escape first, then linkify URLs & highlight #tags
      let safe = esc(part);
      safe = safe.replace(
        /(https?:\/\/[^\s<>"]+)/g,
        '<a class="memo-ext-link" href="$1" target="_blank" rel="noopener noreferrer">$1</a>',
      );
      safe = safe.replace(
        /(^|[\s,，;；(（\[【])#([\u4e00-\u9fa5A-Za-z0-9_./-]{1,24})/g,
        '$1<span class="memo-inline-tag" data-filter-tag="$2">#$2</span>',
      );
      out += '<div class="memo-line">' + safe + '</div>';
    }
  }
  return out;
}

export function renderNoteBody(content) {
  const raw = String(content || '');
  // Split fenced code blocks ```...```
  const blocks = raw.split(/(```[\s\S]*?```)/g);
  let html = '';
  for (const blk of blocks) {
    if (blk.startsWith('```') && blk.endsWith('```') && blk.length >= 6) {
      const code = blk
        .slice(3, -3)
        .replace(/^[a-zA-Z0-9_-]*\n/, '')
        .trim();
      if (code) {
        html +=
          '<div class="code-chip-row"><code>' +
          esc(code) +
          '</code><button type="button" class="copy-btn" data-copy="' +
          esc(code) +
          '">复制</button></div>';
      }
      continue;
    }
    const lines = blk.split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      const task = line.match(/^- \[([ xX])\] (.+)$/);
      if (task) {
        html +=
          '<label class="task"><input type="checkbox" data-task-line ' +
          (task[1] === ' ' ? '' : 'checked') +
          '><span>' +
          esc(task[2]) +
          '</span></label>';
      } else if (looksLikeCommandOrPath(line)) {
        const clean = line.trim();
        html +=
          '<div class="code-chip-row"><code>' +
          esc(clean) +
          '</code><button type="button" class="copy-btn" data-copy="' +
          esc(clean) +
          '">复制</button></div>';
      } else {
        html += renderRichTextLine(line);
      }
    }
  }
  return html || '<div class="memo-line" style="color:var(--text-3)">（空记录）</div>';
}
