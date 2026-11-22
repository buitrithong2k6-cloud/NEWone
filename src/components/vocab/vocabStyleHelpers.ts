import { VocabCategory } from '../../types/vocab';

export interface CategoryVisualStyle {
  badgeClass: string;
  dotClass: string;
}

export function getCategoryVisualStyle(category: VocabCategory): CategoryVisualStyle {
  switch (category) {
    case 'medical':
      return {
        badgeClass: 'bg-[#10B981]/12 border-[#10B981]/30 text-[#34D399]',
        dotClass: 'bg-[#34D399]',
      };
    case 'phrase':
      return {
        badgeClass: 'bg-[#F59E0B]/12 border-[#F59E0B]/30 text-[#FBBF24]',
        dotClass: 'bg-[#FBBF24]',
      };
    case 'specialty':
      return {
        badgeClass: 'bg-[#A855F7]/12 border-[#A855F7]/30 text-[#C084FC]',
        dotClass: 'bg-[#C084FC]',
      };
    default:
      return {
        badgeClass: 'bg-[#7C83FF]/12 border-[#7C83FF]/30 text-[#A5B4FC]',
        dotClass: 'bg-[#7C83FF]',
      };
  }
}

export interface SplitExample {
  english: string;
  vietnamese: string;
}

/**
 * Splits "English sentence (Vietnamese translation)" into clean English & Vietnamese parts.
 */
export function splitExampleSentence(rawExample: string): SplitExample {
  const trimmed = rawExample.trim();
  if (!trimmed) return { english: '', vietnamese: '' };

  const match = trimmed.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (match) {
    return {
      english: match[1].trim().replace(/^["“]|["”]$/g, ''),
      vietnamese: match[2].trim(),
    };
  }

  return {
    english: trimmed.replace(/^["“]|["”]$/g, ''),
    vietnamese: '',
  };
}

export interface HighlightToken {
  text: string;
  isMatch: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits a sentence into safe React text segments highlighting occurrences of the target term/phrase.
 */
export function highlightTermTokens(sentence: string, term: string): HighlightToken[] {
  const cleanTerm = term.trim();
  if (!sentence || !cleanTerm) {
    return [{ text: sentence, isMatch: false }];
  }

  const escaped = escapeRegExp(cleanTerm).replace(/\s+/g, '\\s+');
  const regex = new RegExp(`(${escaped}[a-zA-Z]*)`, 'gi');
  const parts = sentence.split(regex);
  if (parts.length <= 1) {
    return [{ text: sentence, isMatch: false }];
  }

  const lowerTerm = cleanTerm.toLowerCase();
  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      isMatch: part.toLowerCase().startsWith(lowerTerm),
    }));
}

export function parseMorphemePart(raw?: string): { token: string; meaning: string } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'không có' || trimmed.toLowerCase() === 'none') {
    return null;
  }

  const match = trimmed.match(/^([^(]+)\((.+)\)$/);
  if (match) {
    return {
      token: match[1].trim(),
      meaning: match[2].trim(),
    };
  }

  return { token: trimmed, meaning: '' };
}
