import { VocabCard, VocabCategory } from '../types/vocab';

export interface CategoryPresentation {
  label: string;
  dotColorClass: string;
  textColorClass: string;
  badgeBgClass: string;
  borderClass: string;
}

export function getCategoryPresentation(
  category: VocabCategory,
  domainLabel?: string,
): CategoryPresentation {
  switch (category) {
    case 'medical':
      return {
        label: domainLabel?.trim() || 'Y khoa',
        dotColorClass: 'bg-[#10B981]',
        textColorClass: 'text-[#34D399]',
        badgeBgClass: 'bg-[#10B981]/12',
        borderClass: 'border-[#10B981]/30',
      };
    case 'phrase':
      return {
        label: domainLabel?.trim() || 'Cụm từ & Giới từ',
        dotColorClass: 'bg-[#F59E0B]',
        textColorClass: 'text-[#FBBF24]',
        badgeBgClass: 'bg-[#F59E0B]/12',
        borderClass: 'border-[#F59E0B]/30',
      };
    case 'specialty':
      return {
        label: domainLabel?.trim() || 'Chuyên ngành khác',
        dotColorClass: 'bg-[#A855F7]',
        textColorClass: 'text-[#C084FC]',
        badgeBgClass: 'bg-[#A855F7]/12',
        borderClass: 'border-[#A855F7]/30',
      };
    default:
      return {
        label: domainLabel?.trim() || 'Tổng quát',
        dotColorClass: 'bg-[#7C83FF]',
        textColorClass: 'text-[#A5B4FC]',
        badgeBgClass: 'bg-[#7C83FF]/12',
        borderClass: 'border-[#7C83FF]/30',
      };
  }
}

export function inferVocabCategory(
  term: string,
  isMedicalTerm: boolean,
  providedCategory?: VocabCategory,
  providedDomainLabel?: string,
): { category: VocabCategory; domainLabel: string } {
  if (isMedicalTerm || providedCategory === 'medical') {
    return {
      category: 'medical',
      domainLabel: providedDomainLabel?.trim() || 'Y khoa',
    };
  }

  if (providedCategory === 'phrase') {
    return {
      category: 'phrase',
      domainLabel: providedDomainLabel?.trim() || 'Cụm từ & Giới từ',
    };
  }

  if (providedCategory === 'specialty') {
    return {
      category: 'specialty',
      domainLabel: providedDomainLabel?.trim() || 'Chuyên ngành khác',
    };
  }

  const trimmed = term.trim();
  if (trimmed.includes(' ')) {
    return {
      category: 'phrase',
      domainLabel: 'Cụm từ & Giới từ',
    };
  }

  return {
    category: 'general',
    domainLabel: providedDomainLabel?.trim() || 'Tổng quát',
  };
}

export interface TextHighlightSegment {
  text: string;
  isMatch: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits a sentence into safe text segments highlighting occurrences of the target term.
 */
export function buildHighlightedSegments(sentence: string, term: string): TextHighlightSegment[] {
  const cleanSentence = sentence.trim();
  const cleanTerm = term.trim();
  if (!cleanSentence || !cleanTerm) {
    return cleanSentence ? [{ text: cleanSentence, isMatch: false }] : [];
  }

  const pattern = new RegExp(`(${escapeRegExp(cleanTerm)})`, 'gi');
  const parts = cleanSentence.split(pattern);
  const result: TextHighlightSegment[] = [];

  for (const part of parts) {
    if (!part) continue;
    result.push({
      text: part,
      isMatch: part.toLowerCase() === cleanTerm.toLowerCase(),
    });
  }

  return result;
}

/**
 * Splits an AI-formatted example like "She goes daily. (Cô ấy đi hàng ngày.)" into English and Vietnamese parts.
 */
export function splitExampleSentence(example: string): { en: string; vi: string } {
  const trimmed = example.trim();
  if (!trimmed) return { en: '', vi: '' };

  const match = trimmed.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (match && match[1].trim() && match[2].trim()) {
    return {
      en: match[1].trim(),
      vi: match[2].trim(),
    };
  }

  return { en: trimmed, vi: '' };
}

export function isCardDue(card: VocabCard, nowMs: number = Date.now()): boolean {
  return card.nextReviewAt <= nowMs;
}

export function formatCardDueStatus(card: VocabCard, nowMs: number = Date.now()): {
  text: string;
  isDue: boolean;
} {
  if (card.nextReviewAt <= nowMs) {
    return {
      text: card.repetitions === 0 ? 'Thẻ mới · Cần ôn' : 'Đến hạn ôn',
      isDue: true,
    };
  }

  const diffMs = card.nextReviewAt - nowMs;
  const diffDays = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
  return {
    text: `Ôn sau ${diffDays} ngày`,
    isDue: false,
  };
}
