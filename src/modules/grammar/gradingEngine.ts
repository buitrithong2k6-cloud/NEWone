import type {
  GrammarBlankGradeResult,
  GrammarBlankItem,
  GrammarGradeResult,
  GrammarQuestion,
  GrammarUserAnswer,
} from './grammarTypes.ts';

const MAX_EXPANSION_VARIANTS = 16;

const UNAMBIGUOUS_CONTRACTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bwon't\b/g, 'will not'],
  [/\bshan't\b/g, 'shall not'],
  [/\bcan't\b/g, 'cannot'],
  [/\bcan\s+not\b/g, 'cannot'],
  [/\bdon't\b/g, 'do not'],
  [/\bdoesn't\b/g, 'does not'],
  [/\bdidn't\b/g, 'did not'],
  [/\bisn't\b/g, 'is not'],
  [/\baren't\b/g, 'are not'],
  [/\bwasn't\b/g, 'was not'],
  [/\bweren't\b/g, 'were not'],
  [/\bhaven't\b/g, 'have not'],
  [/\bhasn't\b/g, 'has not'],
  [/\bhadn't\b/g, 'had not'],
  [/\bwouldn't\b/g, 'would not'],
  [/\bcouldn't\b/g, 'could not'],
  [/\bshouldn't\b/g, 'should not'],
  [/\bmightn't\b/g, 'might not'],
  [/\bmustn't\b/g, 'must not'],
  [/\bneedn't\b/g, 'need not'],
  [/\bi'm\b/g, 'i am'],
  [/\blet's\b/g, 'let us'],
  [/\b([a-z]+)'re\b/g, '$1 are'],
  [/\b([a-z]+)'ve\b/g, '$1 have'],
  [/\b([a-z]+)'ll\b/g, '$1 will'],
];

const AMBIGUOUS_CONTRACTIONS: ReadonlyArray<{
  pattern: RegExp;
  replacements: readonly [string, string];
}> = [
  // "'d" can expand to either "would" or "had"
  {
    pattern: /\b(i|you|he|she|it|we|they|who|that|there|here)'d\b/,
    replacements: ['$1 would', '$1 had'],
  },
  // Pronoun/wh "'s" can expand to either "is" or "has" (excludes possessive nouns like "John's")
  {
    pattern:
      /\b(he|she|it|that|there|here|what|who|where|when|how|everyone|someone|nobody|nothing|everything)'s\b/,
    replacements: ['$1 is', '$1 has'],
  },
];

export interface NormalizeAnswerOptions {
  stripTrailingPunctuation?: boolean;
}

/**
 * Extracts ordered blank indices from a prompt containing `{{1}}`, `{{2}}`, etc.
 */
export function extractBlankIndices(prompt: string): number[] {
  if (typeof prompt !== 'string' || !prompt) return [];
  const matches = prompt.matchAll(/\{\{\s*(\d+)\s*\}\}/g);
  const seen = new Set<number>();
  const indices: number[] = [];

  for (const match of matches) {
    const idx = Number(match[1]);
    if (Number.isInteger(idx) && idx > 0 && !seen.has(idx)) {
      seen.add(idx);
      indices.push(idx);
    }
  }

  return indices;
}

/**
 * Normalizes spacing, curly apostrophes, case, and optional trailing sentence punctuation.
 */
export function normalizeEnglishAnswer(
  raw: string,
  options: NormalizeAnswerOptions = {},
): string {
  if (typeof raw !== 'string') return '';

  let text = raw
    .normalize('NFKC')
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  // Normalize space before internal commas/semicolons
  text = text.replace(/\s+([,;:.!?])/g, '$1');

  if (options.stripTrailingPunctuation) {
    text = text.replace(/[.!?;,\s]+$/g, '').trim();
  }

  return text;
}

/**
 * Expands unambiguous English contractions into canonical full forms (`don't` -> `do not`, etc.).
 */
export function expandEnglishContractions(normalizedText: string): string {
  let result = normalizedText;
  for (const [pattern, replacement] of UNAMBIGUOUS_CONTRACTIONS) {
    result = result.replace(pattern, replacement);
  }
  return result.replace(/\s+/g, ' ').trim();
}

/**
 * Produces canonical expanded variants for an English string, supporting both unambiguous
 * contractions (`don't`, `isn't`, `I'm`, `'ve`, `'ll`, `won't`, `can't`) and context-dependent
 * contractions (`'d` -> `would` | `had`, pronoun `'s` -> `is` | `has`).
 */
function buildNormalizedVariants(
  raw: string,
  options: NormalizeAnswerOptions = {},
): Set<string> {
  const base = expandEnglishContractions(normalizeEnglishAnswer(raw, options));
  if (!base) return new Set();

  let current = new Set<string>([base]);

  for (const { pattern, replacements } of AMBIGUOUS_CONTRACTIONS) {
    // Expand up to 4 occurrences per sentence while capping total variant count
    for (let step = 0; step < 4; step++) {
      let expandedAny = false;
      const next = new Set<string>();

      for (const candidate of current) {
        if (pattern.test(candidate)) {
          expandedAny = true;
          for (const repl of replacements) {
            if (next.size >= MAX_EXPANSION_VARIANTS) break;
            next.add(candidate.replace(pattern, repl).replace(/\s+/g, ' ').trim());
          }
        } else {
          next.add(candidate);
        }
      }

      current = next;
      if (!expandedAny || current.size >= MAX_EXPANSION_VARIANTS) break;
    }
  }

  return current;
}

function answersMatch(
  userValue: string,
  acceptedAnswers: string[],
  options: NormalizeAnswerOptions = {},
): boolean {
  const userVariants = buildNormalizedVariants(userValue, options);
  if (userVariants.size === 0) return false;

  for (const accepted of acceptedAnswers) {
    if (typeof accepted !== 'string' || !accepted.trim()) continue;
    const acceptedVariants = buildNormalizedVariants(accepted, options);
    for (const candidate of userVariants) {
      if (acceptedVariants.has(candidate)) {
        return true;
      }
    }
  }

  return false;
}

function gradeMcqQuestion(
  question: GrammarQuestion,
  userAnswer: GrammarUserAnswer,
): GrammarGradeResult {
  const options = Array.isArray(question.options) ? question.options : [];
  const correctIdx =
    typeof question.correctOptionIndex === 'number' && Number.isInteger(question.correctOptionIndex)
      ? question.correctOptionIndex
      : -1;
  const expectedAnswers =
    correctIdx >= 0 && correctIdx < options.length ? [options[correctIdx]] : [];

  if (userAnswer === null || userAnswer === undefined || userAnswer === '') {
    return {
      isCorrect: false,
      status: 'unanswered',
      expectedAnswers,
    };
  }

  let selectedIdx: number | null = null;
  if (typeof userAnswer === 'number' && Number.isInteger(userAnswer)) {
    selectedIdx = userAnswer;
  } else if (typeof userAnswer === 'string' && /^\d+$/.test(userAnswer.trim())) {
    selectedIdx = Number(userAnswer.trim());
  }

  if (selectedIdx === null || selectedIdx < 0) {
    return {
      isCorrect: false,
      status: 'unanswered',
      expectedAnswers,
    };
  }

  const isCorrect = correctIdx >= 0 && selectedIdx === correctIdx;
  return {
    isCorrect,
    status: isCorrect ? 'correct' : 'wrong',
    expectedAnswers,
  };
}

function resolveQuestionBlanks(question: GrammarQuestion): GrammarBlankItem[] {
  const promptIndices = extractBlankIndices(question.prompt);

  if (Array.isArray(question.blanks) && question.blanks.length > 0) {
    const byIndex = new Map<number, GrammarBlankItem>();
    for (const item of question.blanks) {
      if (item && Number.isInteger(item.index) && item.index > 0) {
        byIndex.set(item.index, {
          index: item.index,
          acceptedAnswers: Array.isArray(item.acceptedAnswers)
            ? item.acceptedAnswers.filter((ans): ans is string => typeof ans === 'string')
            : [],
          ...(typeof item.hint === 'string' ? { hint: item.hint } : {}),
        });
      }
    }

    if (promptIndices.length > 0) {
      const ordered: GrammarBlankItem[] = [];
      for (const idx of promptIndices) {
        const found = byIndex.get(idx);
        if (found) {
          ordered.push(found);
          byIndex.delete(idx);
        }
      }
      // Append any remaining blanks not explicitly referenced in prompt order
      const remaining = Array.from(byIndex.values()).sort((a, b) => a.index - b.index);
      return [...ordered, ...remaining];
    }

    return Array.from(byIndex.values()).sort((a, b) => a.index - b.index);
  }

  // Fallback for single-blank questions stored with top-level `acceptedAnswers`
  const fallbackAnswers = Array.isArray(question.acceptedAnswers)
    ? question.acceptedAnswers.filter((ans): ans is string => typeof ans === 'string')
    : [];
  const firstIndex = promptIndices[0] ?? 1;
  return [{ index: firstIndex, acceptedAnswers: fallbackAnswers }];
}

function parseFillBlankUserValues(
  userAnswer: GrammarUserAnswer,
  blankCount: number,
): string[] {
  if (Array.isArray(userAnswer)) {
    return userAnswer.map((entry) => (typeof entry === 'string' ? entry : String(entry ?? '')));
  }
  if (typeof userAnswer === 'string') {
    if (blankCount <= 1) {
      return [userAnswer];
    }
    if (userAnswer.includes('||')) {
      return userAnswer.split('||');
    }
    if (userAnswer.includes('|')) {
      return userAnswer.split('|');
    }
    return userAnswer.split(/\s*[;,]\s*/);
  }
  return [];
}

function gradeFillBlankQuestion(
  question: GrammarQuestion,
  userAnswer: GrammarUserAnswer,
): GrammarGradeResult {
  const blanks = resolveQuestionBlanks(question);
  const expectedAnswers = blanks.map((blank) => blank.acceptedAnswers[0] ?? '');

  if (blanks.length === 0) {
    return {
      isCorrect: false,
      status: 'unanswered',
      blankResults: [],
      expectedAnswers: [],
    };
  }

  const rawValues = parseFillBlankUserValues(userAnswer, blanks.length);
  const hasAnyInput = rawValues.some((value) => value.trim().length > 0);

  if (!hasAnyInput) {
    return {
      isCorrect: false,
      status: 'unanswered',
      blankResults: blanks.map((blank) => ({
        index: blank.index,
        userValue: '',
        isCorrect: false,
        acceptedAnswers: blank.acceptedAnswers,
      })),
      expectedAnswers,
    };
  }

  const blankResults: GrammarBlankGradeResult[] = blanks.map((blank, pos) => {
    const userValue = (rawValues[pos] ?? '').trim();
    const isCorrect =
      userValue.length > 0 &&
      answersMatch(userValue, blank.acceptedAnswers, { stripTrailingPunctuation: false });

    return {
      index: blank.index,
      userValue,
      isCorrect,
      acceptedAnswers: blank.acceptedAnswers,
    };
  });

  const allCorrect = blankResults.every((result) => result.isCorrect);
  return {
    isCorrect: allCorrect,
    status: allCorrect ? 'correct' : 'wrong',
    blankResults,
    expectedAnswers,
  };
}

function gradeRewriteQuestion(
  question: GrammarQuestion,
  userAnswer: GrammarUserAnswer,
): GrammarGradeResult {
  const acceptedAnswers = Array.isArray(question.acceptedAnswers)
    ? question.acceptedAnswers.filter((ans): ans is string => typeof ans === 'string' && ans.trim().length > 0)
    : [];

  const rawText =
    typeof userAnswer === 'string'
      ? userAnswer
      : Array.isArray(userAnswer)
        ? userAnswer.join(' ')
        : '';

  if (!rawText.trim()) {
    return {
      isCorrect: false,
      status: 'unanswered',
      expectedAnswers: acceptedAnswers,
    };
  }

  const isCorrect = answersMatch(rawText, acceptedAnswers, {
    stripTrailingPunctuation: true,
  });

  return {
    isCorrect,
    status: isCorrect ? 'correct' : 'wrong',
    expectedAnswers: acceptedAnswers,
  };
}

/**
 * Grades a Grammar question across all 3 supported question types (`mcq`, `fill_blank`, `rewrite`).
 */
export function gradeGrammarQuestion(
  question: GrammarQuestion,
  userAnswer: GrammarUserAnswer,
): GrammarGradeResult {
  switch (question.type) {
    case 'mcq':
      return gradeMcqQuestion(question, userAnswer);
    case 'fill_blank':
      return gradeFillBlankQuestion(question, userAnswer);
    case 'rewrite':
      return gradeRewriteQuestion(question, userAnswer);
    default:
      return {
        isCorrect: false,
        status: 'unanswered',
        expectedAnswers: [],
      };
  }
}
