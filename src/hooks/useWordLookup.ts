import { useCallback, useEffect, useRef, useState } from 'react';
import { dictionaryCache } from '../services/dictionaryCache';
import { lookupWordInContext } from '../services/geminiDictionary';
import {
  playWordPronunciation,
  stopWordPronunciation,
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
}

export interface UseWordLookupReturn {
  selectedWord: SelectedWordInfo | null;
  result: WordLookupResult | null;
  isLoading: boolean;
  error: DictionaryLookupError | null;
  playingAccent: 'us' | 'uk' | null;
  isSaved: boolean;
  selectWord: (word: SelectedWordInfo | null) => void;
  closeLookup: () => void;
  retryLookup: () => void;
  playAccent: (accent: 'us' | 'uk') => Promise<void>;
  toggleSaveWord: () => void;
}

export function useWordLookup({
  onBeforeOpen,
  onNotify,
}: UseWordLookupOptions): UseWordLookupReturn {
  const [selectedWord, setSelectedWord] = useState<SelectedWordInfo | null>(null);
  const [result, setResult] = useState<WordLookupResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<DictionaryLookupError | null>(null);
  const [playingAccent, setPlayingAccent] = useState<'us' | 'uk' | null>(null);
  const [isSaved, setIsSaved] = useState<boolean>(false);

  const requestSeqRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      stopWordPronunciation();
    };
  }, []);

  const executeLookup = useCallback(
    async (wordInfo: SelectedWordInfo, bypassCache = false) => {
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      setError(null);

      // Tier 1 RAM synchronous fast path (0ms)
      if (!bypassCache) {
        const ramHit = dictionaryCache.getFromRam(wordInfo.cleanWord, wordInfo.contextSentence);
        if (ramHit) {
          setResult(ramHit);
          setIsLoading(false);
          setIsSaved(storageService.isVocabSaved(ramHit.word));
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
        setIsSaved(storageService.isVocabSaved(data.word));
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
    [],
  );

  const closeLookup = useCallback(() => {
    requestSeqRef.current += 1;
    stopWordPronunciation();
    setSelectedWord(null);
    setResult(null);
    setError(null);
    setIsLoading(false);
    setPlayingAccent(null);
  }, []);

  const selectWord = useCallback(
    (word: SelectedWordInfo | null) => {
      if (!word) {
        closeLookup();
        return;
      }

      // Auto-pause media playback immediately when tapping any word
      onBeforeOpen?.();
      stopWordPronunciation();
      setPlayingAccent(null);
      setSelectedWord(word);
      setIsSaved(storageService.isVocabSaved(word.cleanWord));
      void executeLookup(word, false);
    },
    [closeLookup, executeLookup, onBeforeOpen],
  );

  const retryLookup = useCallback(() => {
    if (!selectedWord) return;
    void executeLookup(selectedWord, true);
  }, [selectedWord, executeLookup]);

  const playAccent = useCallback(
    async (accent: 'us' | 'uk') => {
      if (!selectedWord) return;
      const spokenWord = result?.word || selectedWord.cleanWord;
      setPlayingAccent(accent);
      try {
        await playWordPronunciation(spokenWord, accent, result?.audioUrls);
      } finally {
        setPlayingAccent((current) => (current === accent ? null : current));
      }
    },
    [selectedWord, result],
  );

  const toggleSaveWord = useCallback(() => {
    if (!selectedWord || !result) return;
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
  }, [selectedWord, result, onNotify]);

  return {
    selectedWord,
    result,
    isLoading,
    error,
    playingAccent,
    isSaved,
    selectWord,
    closeLookup,
    retryLookup,
    playAccent,
    toggleSaveWord,
  };
}
