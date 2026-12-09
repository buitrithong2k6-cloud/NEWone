import { useMemo } from 'react';
import {
  parseAiBlocks,
  sanitizeLatexContent,
} from '../../modules/grammar/aiTextSanitizer';
import type { AiTextBlock } from '../../modules/grammar/grammarTypes';

export interface FormattedGrammarAiTextProps {
  content: string;
  className?: string;
}

type RenderSegment =
  | { kind: 'heading'; text: string }
  | { kind: 'formula'; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] };

const NUMBERED_ITEM_RE = /^\s*(\d+)[.)]\s+(.+)$/;

/**
 * Extra guard ensuring zero raw markdown/LaTeX markers can leak into rendered UI.
 */
function guardCleanDisplayText(text: string): string {
  return text
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\\rightarrow\b/g, '→')
    .replace(/\\Rightarrow\b/g, '⇒')
    .replace(/#{2,}/g, '')
    .replace(/\*\*/g, '')
    .trim();
}

function groupBlocksToSegments(blocks: AiTextBlock[]): RenderSegment[] {
  const segments: RenderSegment[] = [];

  for (const block of blocks) {
    const cleanText = guardCleanDisplayText(block.text);
    if (!cleanText) continue;

    if (block.type === 'heading') {
      segments.push({ kind: 'heading', text: cleanText });
      continue;
    }

    if (block.type === 'formula') {
      segments.push({ kind: 'formula', text: cleanText });
      continue;
    }

    if (block.type === 'bullet') {
      const numberedMatch = NUMBERED_ITEM_RE.exec(cleanText);
      if (numberedMatch) {
        const itemBody = numberedMatch[2].trim();
        const prev = segments[segments.length - 1];
        if (prev && prev.kind === 'ol') {
          prev.items.push(itemBody);
        } else {
          segments.push({ kind: 'ol', items: [itemBody] });
        }
      } else {
        const prev = segments[segments.length - 1];
        if (prev && prev.kind === 'ul') {
          prev.items.push(cleanText);
        } else {
          segments.push({ kind: 'ul', items: [cleanText] });
        }
      }
      continue;
    }

    segments.push({ kind: 'paragraph', text: cleanText });
  }

  return segments;
}

/**
 * Renders clean inline emphasis for short leading labels (e.g., "Lý do sai: ...", "Ví dụ: ...").
 */
function renderInlineEmphasis(text: string) {
  const colonIdx = text.indexOf(':');
  if (colonIdx > 1 && colonIdx <= 34) {
    const label = text.slice(0, colonIdx).trim();
    const rest = text.slice(colonIdx + 1).trim();
    const isFormulaArrow = /[→⇒↔=]/.test(label);
    if (label && rest && !isFormulaArrow && !label.includes('http')) {
      return (
        <>
          <span className="font-semibold text-[var(--es-ink)]">{label}:</span>{' '}
          <span>{rest}</span>
        </>
      );
    }
  }
  return text;
}

export function FormattedGrammarAiText({
  content,
  className = '',
}: FormattedGrammarAiTextProps) {
  const segments = useMemo(() => {
    const sanitized = sanitizeLatexContent(content);
    const blocks = parseAiBlocks(sanitized);
    return groupBlocksToSegments(blocks);
  }, [content]);

  if (segments.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-2.5 select-text ${className}`.trim()}>
      {segments.map((segment, index) => {
        if (segment.kind === 'heading') {
          return (
            <h4
              key={`h-${index}`}
              className="text-xs sm:text-[13px] font-bold uppercase tracking-wide text-[var(--es-ink)] pt-1 first:pt-0 flex items-center gap-2"
            >
              <span
                className="w-1.5 h-3.5 rounded-full bg-accent shrink-0"
                aria-hidden="true"
              />
              <span>{segment.text}</span>
            </h4>
          );
        }

        if (segment.kind === 'formula') {
          return (
            <div
              key={`f-${index}`}
              className="rounded-xl bg-[var(--es-pastel-lavender)] text-[var(--es-pastel-lavender-fg)] border border-accent/20 px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold font-en leading-relaxed"
            >
              {segment.text}
            </div>
          );
        }

        if (segment.kind === 'ol') {
          return (
            <ol key={`ol-${index}`} className="space-y-2 pl-0 list-none">
              {segment.items.map((item, itemIdx) => (
                <li
                  key={`oli-${index}-${itemIdx}`}
                  className="flex items-start gap-2.5 text-[13px] sm:text-sm leading-relaxed text-[var(--es-ink-muted)]"
                >
                  <span className="mt-0.5 w-5 h-5 rounded-full bg-[var(--es-pastel-lavender)] text-[var(--es-pastel-lavender-fg)] text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0">
                    {itemIdx + 1}
                  </span>
                  <span className="min-w-0 flex-1">{renderInlineEmphasis(item)}</span>
                </li>
              ))}
            </ol>
          );
        }

        if (segment.kind === 'ul') {
          return (
            <ul key={`ul-${index}`} className="space-y-1.5 pl-0 list-none">
              {segment.items.map((item, itemIdx) => (
                <li
                  key={`uli-${index}-${itemIdx}`}
                  className="flex items-start gap-2.5 text-[13px] sm:text-sm leading-relaxed text-[var(--es-ink-muted)]"
                >
                  <span
                    className="mt-2 w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">{renderInlineEmphasis(item)}</span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p
            key={`p-${index}`}
            className="text-[13px] sm:text-sm leading-relaxed text-[var(--es-ink-muted)]"
          >
            {renderInlineEmphasis(segment.text)}
          </p>
        );
      })}
    </div>
  );
}
