import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dictionaryCache } from '../services/dictionaryCache';
import { lookupWordInContext } from '../services/geminiDictionary';
import { lookupPhraseWithCache, PhraseLookupResult, PhraseLookupError } from '../services/phraseLookupService';
import {
  AudioPlaybackPhase,
  playUsWord,
  stopWordPronunciation,
  subscribeAudioPlayback,
} from '../services/pronunciationService';
import { storageService } from '../services/storageService';
import {
  DictionaryLookupError,
  WordLookupResult,
} from '../types/dictionary';
import { SelectedWordInfo } from '../types/lesson';
import { VocabCard } from '../types/vocab';

interface UseWordLookupOptions {
  onBeforeOpen?: () => void;
  onNotify: (message: string) => void;
  savedCards?: VocabCard[];
  findSavedCard?: (term: string) => VocabCard | undefined;
  isTermInContextSaved?: (term: string, contextSentence: string) => boolean;
  onToggleVocabCard?: (
    result: WordLookupResult,
    contextSentence: string,
    fallbackIpa?: string,
  ) => Promise<boolean>;
}

export interface UseWordLookupReturn {
  selectedWord: SelectedWordInfo | null;
  result: WordLookupResult | null;
  phraseResult: PhraseLookupResult | null;
  isLoading: boolean;
  error: DictionaryLookupError | null;
  audioStatus: AudioPlaybackPhase;
  isSaved: boolean;
  savedCard: VocabCard | null;
  selectWord: (word: SelectedWordInfo | null) => void;
  selectPhrase: (phrase: string, contextSentence: string) => void;
  closeLookup: () => void;
  retryLookup: () => void;
  playUs: () => Promise<void>;
  toggleSaveWord: () => void;
}

const LOOKUP_AUDIO_KEY = 'word-lookup:us';

function vocabCardToWordLookupResult(card: VocabCard): WordLookupResult {
  const isMedicalTerm = card.category === 'medical' || Boolean(card.medicalBreakdown);
  return {
    word: card.term,
    ipa: card.ipa || '',
    partOfSpeech: card.partOfSpeech || 'word',
    contextualMeaning: card.contextualMeaning,
    example: card.example || card.contextSentence || '',
    isMedicalTerm,
    medicalBreakdown: card.medicalBreakdown,
    category: card.category,
    domainLabel: card.domainLabel,
  };
}

function vocabCardToPhraseLookupResult(card: VocabCard): PhraseLookupResult {
  return {
    phrase: card.term,
    category: (card.partOfSpeech || card.domainLabel || 'Cụm từ & Giới từ') as PhraseLookupResult['category'],
    meaningVi: card.contextualMeaning,
    explanationVi: card.nuance || '',
    exampleEn: card.example || card.contextSentence || '',
    exampleVi: '',
  };
}

export function useWordLookup({
  onBeforeOpen,
  onNotify,
  savedCards,
  findSavedCard,
  isTermInContextSaved,
  onToggleVocabCard,
}: UseWordLookupOptions): UseWordLookupReturn {
  const [selectedWord, setSelectedWord] = useState<SelectedWordInfo | null>(null);
  const [result, setResult] = useState<WordLookupResult | null>(null);
  const [phraseResult, setPhraseResult] = useState<PhraseLookupResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<DictionaryLookupError | null>(null);
  const [audioStatus, setAudioStatus] = useState<AudioPlaybackPhase>('idle');
  const [isSaved, setIsSaved] = useState<boolean>(false);

  const requestSeqRef = useRef<number>(0);

  const findCardInVault = useCallback(
    (term: string): VocabCard | undefined => {
      const normalized = term.trim().toLowerCase();
      if (!normalized) return undefined;
      if (findSavedCard) {
        const hit = findSavedCard(term);
        if (hit && hit.term.trim().toLowerCase() === normalized) {
          return hit;
        }
      }
      if (savedCards && savedCards.length > 0) {
        return savedCards.find(
          (card) => card.term.trim().toLowerCase() === normalized,
        );
      }
      return undefined;
    },
    [findSavedCard, savedCards],
  );

  const checkSaved = useCallback(
    (term: string, contextSentence: string): boolean => {
      if (findCardInVault(term)) {
        return true;
      }
      if (isTermInContextSaved) {
        return isTermInContextSaved(term, contextSentence);
      }
      return storageService.isVocabSaved(term);
    },
    [findCardInVault, isTermInContextSaved],
  );

  useEffect(() => {
    const unsubscribe = subscribeAudioPlayback((state) => {
      setAudioStatus(state.key === LOOKUP_AUDIO_KEY ? state.phase : 'idle');
    });
    return () => {
      unsubscribe();
      stopWordPronunciation();
    };
  }, []);

  const executeLookup = useCallback(
    async (wordInfo: SelectedWordInfo, bypassCache = false) => {
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      setError(null);
      setPhraseResult(null);

      // Tier 0 Vocab Vault synchronous fast path (no Gemini API call)
      if (!bypassCache) {
        const savedHit = findCardInVault(wordInfo.cleanWord);
        if (savedHit) {
          setResult(vocabCardToWordLookupResult(savedHit));
          setIsLoading(false);
          setIsSaved(true);
          return;
        }

        // Tier 1 RAM synchronous fast path (0ms)
        const ramHit = dictionaryCache.getFromRam(wordInfo.cleanWord, wordInfo.contextSentence);
        if (ramHit) {
          setResult(ramHit);
          setIsLoading(false);
          setIsSaved(checkSaved(ramHit.word, wordInfo.contextSentence));
          return;
        }
      }

      setResult(null);
      setIsLoading(true);

      try {
        const data = await lookupWordInContext(wordInfo.cleanWord, wordInfo.contextSentence, {
          bypassCache,
        });
        if (requestSeqRef.current !== seq) return;
        setResult(data);
        setIsSaved(checkSaved(data.word, wordInfo.contextSentence));
      } catch (err: unknown) {
        if (requestSeqRef.current !== seq) return;
        if (err instanceof DictionaryLookupError) {
          setError(err);
        } else {
          setError(
            new DictionaryLookupError(
              'NETWORK_ERROR',
              err instanceof Error ? err.message : 'Không thể tra từ lúc này.',
            ),
          );
        }
      } finally {
        if (requestSeqRef.current === seq) {
          setIsLoading(false);
        }
      }
    },
    [checkSaved, findCardInVault],
  );

  const selectPhrase = useCallback(
    async (phrase: string, contextSentence: string) => {
      onBeforeOpen?.();
      stopWordPronunciation();

      const wordInfo: SelectedWordInfo = {
        segmentId: 'global-selection',
        wordIndex: 0,
        text: phrase,
        cleanWord: phrase,
        contextSentence,
      };

      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      setSelectedWord(wordInfo);
      setError(null);

      // Tier 0 Vocab Vault fast path for saved phrases / multi-word terms
      const savedHit = findCardInVault(phrase);
      if (savedHit) {
        const isPhraseOnly =
          savedHit.category === 'phrase' &&
          !savedHit.medicalBreakdown &&
          (!savedHit.ipa || savedHit.ipa.startsWith('['));
        if (isPhraseOnly) {
          setResult(null);
          setPhraseResult(vocabCardToPhraseLookupResult(savedHit));
        } else {
          setPhraseResult(null);
          setResult(vocabCardToWordLookupResult(savedHit));
        }
        setIsLoading(false);
        setIsSaved(true);
        return;
      }

      setResult(null);
      setPhraseResult(null);
      setIsLoading(true);

      const isSavedNow = checkSaved(phrase, contextSentence);
      setIsSaved(isSavedNow);

      try {
        const data = await lookupPhraseWithCache(phrase, contextSentence);
        if (requestSeqRef.current !== seq) return;
        setPhraseResult(data);
        setIsSaved(checkSaved(data.phrase, contextSentence));
      } catch (err: unknown) {
        if (requestSeqRef.current !== seq) return;
        if (err instanceof PhraseLookupError) {
          setError(
            new DictionaryLookupError(
              err.code as any,
              err.message,
            ),
          );
        } else {
          setError(
            new DictionaryLookupError(
              'NETWORK_ERROR',
              err instanceof Error ? err.message : 'Không thể tra cụm từ lúc này.',
            ),
          );
        }
      } finally {
        if (requestSeqRef.current === seq) {
          setIsLoading(false);
        }
      }
    },
    [onBeforeOpen, checkSaved, findCardInVault],
  );

  const closeLookup = useCallback(() => {
    requestSeqRef.current += 1;
    stopWordPronunciation();
    setSelectedWord(null);
    setResult(null);
    setPhraseResult(null);
    setError(null);
    setIsLoading(false);
  }, []);

  const selectWord = useCallback(
    (word: SelectedWordInfo | null) => {
      if (!word) {
        closeLookup();
        return;
      }

      const trimmed = word.cleanWord.trim();
      const wordsCount = trimmed.split(/\s+/).filter(Boolean).length;

      if (wordsCount >= 2) {
        void selectPhrase(trimmed, word.contextSentence);
        return;
      }

      onBeforeOpen?.();
      stopWordPronunciation();
      setPhraseResult(null);
      setSelectedWord(word);
      setIsSaved(checkSaved(word.cleanWord, word.contextSentence));
      void executeLookup(word, false);
    },
    [closeLookup, executeLookup, onBeforeOpen, checkSaved, selectPhrase],
  );

  const retryLookup = useCallback(() => {
    if (!selectedWord) return;
    const trimmed = selectedWord.cleanWord.trim();
    const wordsCount = trimmed.split(/\s+/).filter(Boolean).length;
    if (wordsCount >= 2) {
      void selectPhrase(trimmed, selectedWord.contextSentence);
    } else {
      void executeLookup(selectedWord, true);
    }
  }, [selectedWord, executeLookup, selectPhrase]);

  const playUs = useCallback(async () => {
    if (!selectedWord) return;
    if (phraseResult) {
      const textToSpeak = phraseResult.phrase;
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(textToSpeak);
        utterance.lang = 'en-US';
        utterance.rate = 0.95;
        window.speechSynthesis.speak(utterance);
      } else {
        await playUsWord(textToSpeak, LOOKUP_AUDIO_KEY);
      }
      return;
    }
    const spokenWord = result?.word || selectedWord.cleanWord;
    await playUsWord(spokenWord, LOOKUP_AUDIO_KEY);
  }, [selectedWord, result, phraseResult]);

  const savedCard = useMemo<VocabCard | null>(() => {
    if (!selectedWord) return null;
    const lookupTerm =
      phraseResult?.phrase || result?.word || selectedWord.cleanWord;
    return (
      findCardInVault(lookupTerm) ??
      findCardInVault(selectedWord.cleanWord) ??
      null
    );
  }, [selectedWord, phraseResult, result, findCardInVault]);

  const hasVaultSource = Boolean(savedCards || findSavedCard);
  const effectiveIsSaved = hasVaultSource ? Boolean(savedCard) : isSaved;

  const toggleSaveWord = useCallback(() => {
    if (!selectedWord) return;
    const targetContextSentence = savedCard
      ? savedCard.contextSentence
      : selectedWord.contextSentence;

    if (phraseResult) {
      if (onToggleVocabCard) {
        const mappedResult: WordLookupResult = {
          word: phraseResult.phrase,
          ipa: `[${phraseResult.category}]`,
          partOfSpeech: phraseResult.category,
          contextualMeaning: phraseResult.meaningVi,
          example: `${phraseResult.exampleEn} (${phraseResult.exampleVi})`,
          isMedicalTerm: false,
          category: 'phrase',
          domainLabel: phraseResult.category,
        };
        void onToggleVocabCard(mappedResult, targetContextSentence, '').then((nowSaved) => {
          setIsSaved(nowSaved);
        });
        return;
      }

      const nowSaved = storageService.toggleSavedVocab({
        word: phraseResult.phrase,
        ipa: `[${phraseResult.category}]`,
        partOfSpeech: phraseResult.category,
        contextualMeaning: phraseResult.meaningVi,
        example: `${phraseResult.exampleEn} (${phraseResult.exampleVi})`,
        contextSentence: targetContextSentence,
        isMedicalTerm: false,
        savedAt: Date.now(),
      });
      setIsSaved(nowSaved);
      onNotify(
        nowSaved
          ? `Đã lưu cụm từ "${phraseResult.phrase}" vào danh sách ôn tập.`
          : `Đã bỏ lưu cụm từ "${phraseResult.phrase}".`,
      );
      return;
    }

    if (!result) return;

    if (onToggleVocabCard) {
      void onToggleVocabCard(result, targetContextSentence, selectedWord.ipa || '').then(
        (nowSaved) => {
          setIsSaved(nowSaved);
        },
      );
      return;
    }

    const nowSaved = storageService.toggleSavedVocab({
      word: result.word,
      ipa: result.ipa || selectedWord.ipa || '',
      partOfSpeech: result.partOfSpeech,
      contextualMeaning: result.contextualMeaning,
      example: result.example,
      contextSentence: targetContextSentence,
      isMedicalTerm: result.isMedicalTerm,
      medicalBreakdown: result.medicalBreakdown,
      savedAt: Date.now(),
    });
    setIsSaved(nowSaved);
    onNotify(
      nowSaved
        ? `Đã lưu từ "${result.word}" vào danh sách ôn tập.`
        : `Đã bỏ lưu từ "${result.word}".`,
    );
  }, [selectedWord, savedCard, result, phraseResult, onToggleVocabCard, onNotify]);

  return {
    selectedWord,
    result,
    phraseResult,
    isLoading,
    error,
    audioStatus,
    isSaved: effectiveIsSaved,
    savedCard,
    selectWord,
    selectPhrase,
    closeLookup,
    retryLookup,
    playUs,
    toggleSaveWord,
  };
}
