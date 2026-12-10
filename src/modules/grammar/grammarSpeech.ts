import type { GrammarBlankItem, GrammarQuestion } from './grammarTypes';

const BLANK_MARKER_GLOBAL_RE = /\{\{\s*(\d+)\s*\}\}|_{2,}/g;
const BLANK_MARKER_TEST_RE = /\{\{\s*\d+\s*\}\}|_{2,}/;
const MCQ_OPTION_PREFIX_RE = /^[A-Fa-f](?:\s*[.):]\s+|\s+-\s+)/;
const TRAILING_PAREN_HINT_RE = /^(\s*\(([^()]{1,60})\))/;
const PRECEDING_PAREN_HINT_RE = /(\(([^()]{1,48})\)\s*)$/;

function normalizeSpeechWhitespace(text: string): string {
  return text
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

function stripOptionPrefix(option: string): string {
  return option.trim().replace(MCQ_OPTION_PREFIX_RE, '').trim();
}

function normalizeHintCompare(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Determines whether a parenthetical placed immediately BEFORE a blank is a verb/word hint
 * (e.g. `(see)`, `(not / wait)`, `(be)`) rather than a regular parenthetical clause.
 */
function isLikelyPrecedingBlankHint(innerText: string, expectedHint?: string): boolean {
  const cleaned = normalizeHintCompare(innerText);
  if (!cleaned) return false;

  if (expectedHint && normalizeHintCompare(expectedHint) === cleaned) {
    return true;
  }

  // Verb hints frequently use slashes, e.g. "(not/wait)" or "(not / finish)"
  if (cleaned.includes('/')) {
    return cleaned.length <= 40;
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 3) return false;

  const clauseStarters = new Set(['who', 'which', 'that', 'where', 'when', 'whose', 'whom']);
  if (words.length > 1 && clauseStarters.has(words[0])) {
    return false;
  }

  return /^[a-z0-9\s'/-]+$/i.test(cleaned);
}

function buildBlankLookup(question: GrammarQuestion): {
  byIndex: Map<number, GrammarBlankItem>;
  ordered: GrammarBlankItem[];
} {
  const byIndex = new Map<number, GrammarBlankItem>();
  const ordered: GrammarBlankItem[] = [];

  if (Array.isArray(question.blanks) && question.blanks.length > 0) {
    for (const item of question.blanks) {
      if (item && Number.isInteger(item.index) && item.index > 0) {
        byIndex.set(item.index, item);
      }
    }
    ordered.push(...Array.from(byIndex.values()).sort((a, b) => a.index - b.index));
  } else if (Array.isArray(question.acceptedAnswers) && question.acceptedAnswers.length > 0) {
    const fallbackBlank: GrammarBlankItem = {
      index: 1,
      acceptedAnswers: question.acceptedAnswers,
    };
    byIndex.set(1, fallbackBlank);
    ordered.push(fallbackBlank);
  }

  return { byIndex, ordered };
}

function resolveFirstAnswer(blank: GrammarBlankItem | undefined, fallbackList?: string[]): string {
  if (blank && Array.isArray(blank.acceptedAnswers)) {
    const first = blank.acceptedAnswers.find((ans) => typeof ans === 'string' && ans.trim().length > 0);
    if (first) return first.trim();
  }
  if (Array.isArray(fallbackList)) {
    const firstFallback = fallbackList.find((ans) => typeof ans === 'string' && ans.trim().length > 0);
    if (firstFallback) return firstFallback.trim();
  }
  return '';
}

function buildFillBlankSpeechText(question: GrammarQuestion, isSubmitted: boolean): string {
  const rawPrompt = typeof question.prompt === 'string' ? question.prompt : '';
  if (!rawPrompt.trim()) return '';

  const { byIndex, ordered } = buildBlankLookup(question);
  const matcher = new RegExp(BLANK_MARKER_GLOBAL_RE.source, 'g');

  let result = '';
  let lastIndex = 0;
  let blankOrderCounter = 0;
  let foundAnyMarker = false;
  let match: RegExpExecArray | null;

  while ((match = matcher.exec(rawPrompt)) !== null) {
    foundAnyMarker = true;
    const matchStart = match.index;
    const matchEnd = matcher.lastIndex;
    const explicitIndex = match[1] ? Number(match[1]) : null;
    blankOrderCounter += 1;

    const matchedBlank =
      explicitIndex !== null
        ? (byIndex.get(explicitIndex) ?? ordered[blankOrderCounter - 1])
        : (byIndex.get(blankOrderCounter) ?? ordered[blankOrderCounter - 1]);

    // Append text preceding this blank, stripping an adjacent leading verb hint if present
    let prefixSegment = rawPrompt.slice(lastIndex, matchStart);
    const precedingHintMatch = PRECEDING_PAREN_HINT_RE.exec(prefixSegment);
    if (precedingHintMatch && isLikelyPrecedingBlankHint(precedingHintMatch[2], matchedBlank?.hint)) {
      prefixSegment = prefixSegment.slice(0, prefixSegment.length - precedingHintMatch[1].length);
    }
    result += prefixSegment;

    // Strip any parenthetical verb/word hint placed immediately after the blank token
    let nextCursor = matchEnd;
    const remainder = rawPrompt.slice(matchEnd);
    const trailingHintMatch = TRAILING_PAREN_HINT_RE.exec(remainder);
    if (trailingHintMatch) {
      nextCursor += trailingHintMatch[1].length;
    }

    if (isSubmitted) {
      const answer = resolveFirstAnswer(
        matchedBlank,
        blankOrderCounter === 1 ? question.acceptedAnswers : undefined,
      );
      result += answer ? ` ${answer} ` : ' blank ';
    } else {
      result += ' blank ';
    }

    lastIndex = nextCursor;
    matcher.lastIndex = nextCursor;
  }

  result += rawPrompt.slice(lastIndex);

  // Fallback for fill-blank prompts without {{i}} or ___ tokens (e.g., inline "(hint)" only)
  if (!foundAnyMarker && isSubmitted && ordered.length > 0) {
    let fallbackText = result;
    for (const blank of ordered) {
      const answer = resolveFirstAnswer(blank);
      if (answer && blank.hint && blank.hint.trim()) {
        const escapedHint = blank.hint.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const hintRe = new RegExp(`\\(\\s*${escapedHint}\\s*\\)`, 'i');
        if (hintRe.test(fallbackText)) {
          fallbackText = fallbackText.replace(hintRe, ` ${answer} `);
        }
      }
    }
    return normalizeSpeechWhitespace(fallbackText);
  }

  return normalizeSpeechWhitespace(result);
}

function buildMcqSpeechText(question: GrammarQuestion, isSubmitted: boolean): string {
  const rawPrompt = typeof question.prompt === 'string' ? question.prompt : '';
  if (!rawPrompt.trim()) return '';

  const hasBlank = BLANK_MARKER_TEST_RE.test(rawPrompt);

  if (!isSubmitted) {
    const preSubmit = rawPrompt.replace(BLANK_MARKER_GLOBAL_RE, ' blank ');
    return normalizeSpeechWhitespace(preSubmit);
  }

  if (!hasBlank) {
    return normalizeSpeechWhitespace(rawPrompt);
  }

  const options = Array.isArray(question.options) ? question.options : [];
  const correctIdx =
    typeof question.correctOptionIndex === 'number' && Number.isInteger(question.correctOptionIndex)
      ? question.correctOptionIndex
      : -1;
  const rawCorrectOption =
    correctIdx >= 0 && correctIdx < options.length && typeof options[correctIdx] === 'string'
      ? options[correctIdx]
      : '';
  const cleanCorrectOption = stripOptionPrefix(rawCorrectOption);

  if (!cleanCorrectOption) {
    return normalizeSpeechWhitespace(rawPrompt.replace(BLANK_MARKER_GLOBAL_RE, ' blank '));
  }

  const allBlanks = rawPrompt.match(BLANK_MARKER_GLOBAL_RE) ?? [];
  if (allBlanks.length > 1) {
    const splitParts = cleanCorrectOption
      .split(/\s*(?:\/|\.{3}|…|\s-\s|–|—)\s*/)
      .map((part) => part.trim())
      .filter(Boolean);

    if (splitParts.length === allBlanks.length) {
      let partIdx = 0;
      const filled = rawPrompt.replace(BLANK_MARKER_GLOBAL_RE, () => {
        const nextPart = splitParts[partIdx] ?? 'blank';
        partIdx += 1;
        return ` ${nextPart} `;
      });
      return normalizeSpeechWhitespace(filled);
    }
  }

  let replacedFirst = false;
  const filledPrompt = rawPrompt.replace(BLANK_MARKER_GLOBAL_RE, () => {
    if (!replacedFirst) {
      replacedFirst = true;
      return ` ${cleanCorrectOption} `;
    }
    return ' blank ';
  });

  return normalizeSpeechWhitespace(filledPrompt);
}

function buildRewriteSpeechText(question: GrammarQuestion, isSubmitted: boolean): string {
  const rawPrompt = typeof question.prompt === 'string' ? question.prompt : '';

  if (isSubmitted && Array.isArray(question.acceptedAnswers)) {
    const firstAnswer = question.acceptedAnswers.find(
      (ans) => typeof ans === 'string' && ans.trim().length > 0,
    );
    if (firstAnswer) {
      return normalizeSpeechWhitespace(firstAnswer);
    }
  }

  return normalizeSpeechWhitespace(rawPrompt);
}

/**
 * Builds clean, natural en-US speech text for any Grammar question before or after submission.
 */
export function buildGrammarSpeechText(question: GrammarQuestion, isSubmitted: boolean): string {
  if (!question) return '';

  switch (question.type) {
    case 'fill_blank':
      return buildFillBlankSpeechText(question, isSubmitted);
    case 'mcq':
      return buildMcqSpeechText(question, isSubmitted);
    case 'rewrite':
      return buildRewriteSpeechText(question, isSubmitted);
    default:
      return normalizeSpeechWhitespace(typeof question.prompt === 'string' ? question.prompt : '');
  }
}
