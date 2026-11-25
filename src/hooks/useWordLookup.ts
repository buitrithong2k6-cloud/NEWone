import { useCallback, useEffect, useRef, useState } from 'react';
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

interface UseWordLookupOptions {
  onBeforeOpen?: () => void;
  onNotify: (message: string) => void;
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
  selectWord: (word: SelectedWordInfo | null) => void;
  selectPhrase: (phrase: string, contextSentence: string) => void;
  closeLookup: () => void;
  retryLookup: () => void;
  playUs: () => Promise<void>;
  toggleSaveWord: () => void;
}

const LOOKUP_AUDIO_KEY = 'word-lookup:us';

export function useWordLookup({
  onBeforeOpen,
  onNotify,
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

  const checkSaved = useCallback(
    (term: string, contextSentence: string): boolean => {
      if (isTermInContextSaved) {
        return isTermInContextSaved(term, contextSentence);
      }
      return storageService.isVocabSaved(term);
    },
    [isTermInContextSaved],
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

      // Tier 1 RAM synchronous fast path (0ms)
      if (!bypassCache) {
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
    [checkSaved],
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

      setSelectedWord(wordInfo);
      setResult(null);
      setPhraseResult(null);
      setError(null);
      setIsLoading(true);

      const isSavedNow = checkSaved(phrase, contextSentence);
      setIsSaved(isSavedNow);

      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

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
    [onBeforeOpen, checkSaved],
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

  const toggleSaveWord = useCallback(() => {
    if (!selectedWord) return;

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
        void onToggleVocabCard(mappedResult, selectedWord.contextSentence, '').then((nowSaved) => {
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
        contextSentence: selectedWord.contextSentence,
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
      void onToggleVocabCard(result, selectedWord.contextSentence, selectedWord.ipa || '').then(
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
      contextSentence: selectedWord.contextSentence,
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
  }, [selectedWord, result, phraseResult, onToggleVocabCard, onNotify]);

  return {
    selectedWord,
    result,
    phraseResult,
    isLoading,
    error,
    audioStatus,
    isSaved,
    selectWord,
    selectPhrase,
    closeLookup,
    retryLookup,
    playUs,
    toggleSaveWord,
  };
}
