import type { AiTextBlock } from './grammarTypes.ts';

const TRANSLATION_LABEL_PREFIX_RE =
  /^(?:bản\s*dịch(?:\s*tiếng\s*việt)?|dịch\s*nghĩa|dịch\s*sang\s*tiếng\s*việt|dịch|nghĩa\s*tiếng\s*việt|nghĩa|vietnamese\s*translation|translation)\s*[:：\-–—]\s*/i;

const FORMULA_HINT_RE =
  /(?:→|⇒|↔|\b(?:V-ing|V-ed|V-inf|V-bare|V0|V1|V2|V3|Ved|Ving)\b|\bS\s*\+|\+\s*(?:O|V|N|Adj|Adv|be|have|has|had|will|would|to\s+V)\b)/;

function stripCodeFences(input: string): string {
  return input
    .replace(/```[a-zA-Z0-9_-]*\s*\n?/g, '')
    .replace(/```/g, '');
}

/**
 * Pure sanitizer for short AI translation responses:
 * - Removes code fences, leftover markdown/LaTeX characters (`*_#$`)
 * - Strips redundant prefixes like "Bản dịch:" or "Dịch nghĩa:"
 * - Unwraps outer quotes and collapses whitespace cleanly
 */
export function cleanTranslationOutput(raw: string): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';

  let text = stripCodeFences(raw).replace(/\r\n?/g, '\n').trim();

  // Remove any leading markdown headings/bullets/emphasis before label check
  text = text.replace(/^[\s#*>_`~-]+/, '').trim();

  // Strip repeated redundant translation labels (e.g., "Bản dịch: Dịch nghĩa: ...")
  for (let i = 0; i < 3; i++) {
    const stripped = text.replace(TRANSLATION_LABEL_PREFIX_RE, '').trim();
    if (stripped === text) break;
    text = stripped;
  }

  // Strip stray markdown/LaTeX tokens (* _ # $ `)
  text = text.replace(/[*_#$`]/g, '');

  // Collapse internal line breaks and extra spaces into clean single-line prose
  text = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Unwrap matching outer quotation marks if the entire translation was quoted
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'")) ||
    (text.startsWith('“') && text.endsWith('”'))
  ) {
    text = text.slice(1, -1).trim();
  }

  // Re-check label in case it was inside quotes
  text = text.replace(TRANSLATION_LABEL_PREFIX_RE, '').trim();

  return text;
}

/**
 * Pure sanitizer for longer AI grammar explanations & summaries:
 * - Replaces LaTeX arrows and verb-form subscripts (`V_{ing}`, `V_ed`, `V_1`...)
 * - Strips `$$`, `$`, horizontal rules (`---`), markdown bold (`**`) and headings (`###`)
 * - Preserves clean line breaks and `- ` bullet structure
 */
export function sanitizeLatexContent(raw: string): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';

  let text = stripCodeFences(raw).replace(/\r\n?/g, '\n');

  // Unwrap common LaTeX text wrappers before removing braces/backslashes
  text = text.replace(/\\(?:text|textbf|textit|textrm|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, '$1');

  // Convert LaTeX arrows and common math symbols to clean Unicode
  text = text
    .replace(/\\(?:Longrightarrow|Rightarrow|implies)\b/g, '⇒')
    .replace(/\\(?:longrightarrow|rightarrow|to)\b/g, '→')
    .replace(/\\(?:Longleftrightarrow|Leftrightarrow|leftrightarrow|iff)\b/g, '↔')
    .replace(/\\neq\b/g, '≠')
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\quad\b|\\qquad\b/g, ' ');

  // Normalize English grammar verb notations (V_{ing}, V_ing, V_{ed}, V_1, V_2, V_3, V_0...)
  text = text
    .replace(/\b([Vv])_\{?\s*-?ing\s*\}?\b/g, 'V-ing')
    .replace(/\b([Vv])_\{?\s*-?ed\s*\}?\b/g, 'V-ed')
    .replace(/\b([Vv])_\{?\s*-?inf\s*\}?\b/g, 'V-inf')
    .replace(/\b([Vv])_\{?\s*-?bare\s*\}?\b/g, 'V-bare')
    .replace(/\b([Vv])_\{?\s*([0-3])\s*\}?\b/g, 'V$2')
    .replace(/\b([Vv])_\{?\s*([a-zA-Z0-9/-]+)\s*\}?\b/g, 'V-$2');

  // Strip LaTeX math delimiters
  text = text.replace(/\$\$/g, '').replace(/\$/g, '');

  // Clean line by line: remove horizontal rules, headings, stray markdown markers
  const cleanedLines: string[] = [];
  for (const rawLine of text.split('\n')) {
    let line = rawLine.trim();

    if (!line) {
      cleanedLines.push('');
      continue;
    }

    // Remove standalone horizontal dividers (---, ***, ___)
    if (/^[-*_—–=]{3,}$/.test(line)) {
      continue;
    }

    // Convert markdown `* item` or `• item` bullet prefix to uniform `- item` before stripping `*`
    line = line.replace(/^\s*(?:\*|•)\s+/, '- ');

    // Remove leading markdown heading hashes (###, ##, #) and blockquotes
    line = line.replace(/^#{1,6}\s*/, '').replace(/^>\s*/, '');

    // Remove leftover bold/italic/code/hash formatting tokens
    line = line
      .replace(/\*\*/g, '')
      .replace(/__/g, '')
      .replace(/#{2,}/g, '')
      .replace(/`/g, '')
      .replace(/\*/g, '')
      .replace(/(^|\s)_([^_]+)_(?=$|\s|[.,;:!?])/g, '$1$2');

    // Clean leftover LaTeX spacing escapes
    line = line.replace(/\\[,;! ]/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();

    if (line) {
      cleanedLines.push(line);
    }
  }

  // Collapse consecutive blank lines to at most one
  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Splits sanitized AI grammar text into structured display blocks (`heading`, `formula`, `bullet`, `paragraph`)
 * so UI components can render crisp cards without raw Markdown or LaTeX syntax.
 */
export function parseAiBlocks(raw: string): AiTextBlock[] {
  const sanitized = sanitizeLatexContent(raw);
  if (!sanitized) return [];

  const blocks: AiTextBlock[] = [];
  const lines = sanitized.split('\n');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Unordered bullets
    if (/^[-•]\s+/.test(line)) {
      const content = line.replace(/^[-•]\s+/, '').trim();
      if (content) {
        blocks.push({ type: 'bullet', text: content });
      }
      continue;
    }

    // Numbered rules/items (e.g. "1. ...", "2) ...")
    if (/^\d+[.)]\s+/.test(line)) {
      blocks.push({ type: 'bullet', text: line });
      continue;
    }

    // Explicit formula line (prefix "Công thức:" or contains structural arrows/verb forms)
    if (
      /^(?:công\s*thức|cấu\s*trúc)\s*[:：]/i.test(line) &&
      line.replace(/^(?:công\s*thức|cấu\s*trúc)\s*[:：]\s*/i, '').length > 0
    ) {
      blocks.push({ type: 'formula', text: line });
      continue;
    }

    // Standalone short heading ending with ":" (e.g., "Lý do sai:", "3 quy tắc cần nhớ:")
    if (line.endsWith(':') && line.length <= 68 && !FORMULA_HINT_RE.test(line)) {
      blocks.push({ type: 'heading', text: line.slice(0, -1).trim() });
      continue;
    }

    // Structural grammar formula line (e.g., "S + have/has + V3/V-ed → Hiện tại hoàn thành")
    if (FORMULA_HINT_RE.test(line) && line.length <= 140) {
      blocks.push({ type: 'formula', text: line });
      continue;
    }

    blocks.push({ type: 'paragraph', text: line });
  }

  return blocks;
}
