import { useCallback, useEffect, useRef, useState } from 'react';
import { dictionaryCache } from '../services/dictionaryCache';
import { lookupWordInContext } from '../services/geminiDictionary';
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
  isLoading: boolean;
  error: DictionaryLookupError | null;
  audioStatus: AudioPlaybackPhase;
  isSaved: boolean;
  selectWord: (word: SelectedWordInfo | null) => void;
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

  const closeLookup = useCallback(() => {
    requestSeqRef.current += 1;
    stopWordPronunciation();
    setSelectedWord(null);
    setResult(null);
    setError(null);
    setIsLoading(false);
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
      setSelectedWord(word);
      setIsSaved(checkSaved(word.cleanWord, word.contextSentence));
      void executeLookup(word, false);
    },
    [closeLookup, executeLookup, onBeforeOpen, checkSaved],
  );

  const retryLookup = useCallback(() => {
    if (!selectedWord) return;
    void executeLookup(selectedWord, true);
  }, [selectedWord, executeLookup]);

  const playUs = useCallback(async () => {
    if (!selectedWord) return;
    const spokenWord = result?.word || selectedWord.cleanWord;
    await playUsWord(spokenWord, LOOKUP_AUDIO_KEY);
  }, [selectedWord, result]);

  const toggleSaveWord = useCallback(() => {
    if (!selectedWord || !result) return;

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
  }, [selectedWord, result, onToggleVocabCard, onNotify]);

  return {
    selectedWord,
    result,
    isLoading,
    error,
    audioStatus,
    isSaved,
    selectWord,
    closeLookup,
    retryLookup,
    playUs,
    toggleSaveWord,
  };
}
