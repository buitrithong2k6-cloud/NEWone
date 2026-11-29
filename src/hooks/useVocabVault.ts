import { useCallback, useEffect, useMemo, useState } from 'react';
import { lookupWordInContext } from '../services/geminiDictionary';
import {
  AudioPlaybackState,
  playUsSentence,
  playUsWord,
  SentencePlaybackRate,
  stopWordPronunciation,
  subscribeAudioPlayback,
} from '../services/pronunciationService';
import {
  applySrsRating,
  buildVocabCardId,
  deleteVocabCard,
  getAllVocabCards,
  isCardDue,
  putVocabCard,
  upsertVocabCard,
  upsertVocabCardsPreserveSRS,
} from '../services/vocabStorage';
import { WordLookupResult } from '../types/dictionary';
import { SrsRating, VocabCard, VocabCardInput, VocabFilterKey } from '../types/vocab';

interface UseVocabVaultOptions {
  onNotify: (message: string) => void;
  onMutated?: () => void;
}

export interface UseVocabVaultReturn {
  cards: VocabCard[];
  isLoaded: boolean;
  dueCount: number;
  srsFilter: VocabFilterKey;
  setSrsFilter: (filter: VocabFilterKey) => void;
  sessionQueue: VocabCard[];
  sessionTotal: number;
  sessionCompleted: number;
  currentCardIndex: number;
  canGoPrev: boolean;
  canGoNext: boolean;
  currentCard: VocabCard | null;
  isFlipped: boolean;
  showContextSentence: boolean;
  audioState: AudioPlaybackState;
  flipCard: () => void;
  toggleContextSentence: () => void;
  goPrevCard: () => void;
  goNextCard: () => void;
  rateCurrentCard: (rating: SrsRating) => Promise<void>;
  restartDueSession: () => void;
  practiceAllCards: () => void;
  isTermInContextSaved: (term: string, contextSentence: string) => boolean;
  toggleSaveFromLookup: (
    result: WordLookupResult,
    contextSentence: string,
    fallbackIpa?: string,
  ) => Promise<boolean>;
  addManualTerm: (term: string, contextSentence: string) => Promise<VocabCard>;
  saveGeneratedCards: (inputs: VocabCardInput[]) => Promise<VocabCard[]>;
  removeCard: (cardId: string) => Promise<void>;
  playCardUsAudio: (card: VocabCard) => Promise<void>;
  playExampleUsAudio: (
    cardId: string,
    sentence: string,
    rate?: SentencePlaybackRate,
  ) => Promise<void>;
  reload: () => Promise<void>;
}

function matchesFilter(card: VocabCard, filter: VocabFilterKey, now: number): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'due':
      return isCardDue(card, now);
    case 'medical':
      return card.category === 'medical';
    case 'phrase':
      return card.category === 'phrase';
    case 'specialty':
      return card.category === 'specialty';
    default:
      return true;
  }
}

export function useVocabVault({ onNotify, onMutated }: UseVocabVaultOptions): UseVocabVaultReturn {
  const [cards, setCards] = useState<VocabCard[]>([]);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [srsFilter, setSrsFilterState] = useState<VocabFilterKey>('all');
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [sessionTotal, setSessionTotal] = useState<number>(0);
  const [sessionCompleted, setSessionCompleted] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [showContextSentence, setShowContextSentence] = useState<boolean>(false);
  const [audioState, setAudioState] = useState<AudioPlaybackState>({ key: null, phase: 'idle' });

  const buildDueQueueIds = useCallback((sourceCards: VocabCard[], filter: VocabFilterKey) => {
    const now = Date.now();
    return sourceCards
      .filter((card) => isCardDue(card, now) && matchesFilter(card, filter, now))
      .sort((a, b) => a.nextReviewAt - b.nextReviewAt)
      .map((card) => card.id);
  }, []);

  const reload = useCallback(async () => {
    const loaded = await getAllVocabCards();
    setCards(loaded);
    const dueIds = buildDueQueueIds(loaded, srsFilter);
    setQueueIds(dueIds);
    setCurrentIndex(0);
    setSessionTotal(dueIds.length);
    setSessionCompleted(0);
    setIsFlipped(false);
    setShowContextSentence(false);
    setIsLoaded(true);
  }, [buildDueQueueIds, srsFilter]);

  // Load & migrate IndexedDB vocab cards on mount + subscribe to audio engine state
  useEffect(() => {
    let active = true;
    const unsubscribeAudio = subscribeAudioPlayback(setAudioState);

    void getAllVocabCards().then((loaded) => {
      if (!active) return;
      setCards(loaded);
      const initialIds = buildDueQueueIds(loaded, 'all');
      setQueueIds(initialIds);
      setCurrentIndex(0);
      setSessionTotal(initialIds.length);
      setSessionCompleted(0);
      setIsLoaded(true);
    });

    return () => {
      active = false;
      unsubscribeAudio();
      stopWordPronunciation();
    };
  }, [buildDueQueueIds]);

  const cardById = useMemo(() => {
    const map = new Map<string, VocabCard>();
    for (const card of cards) {
      map.set(card.id, card);
    }
    return map;
  }, [cards]);

  const dueCount = useMemo(() => {
    const now = Date.now();
    return cards.filter((card) => isCardDue(card, now)).length;
  }, [cards]);

  const sessionQueue = useMemo(() => {
    const list: VocabCard[] = [];
    for (const id of queueIds) {
      const found = cardById.get(id);
      if (found) list.push(found);
    }
    return list;
  }, [queueIds, cardById]);

  const safeCardIndex =
    sessionQueue.length === 0 ? 0 : Math.min(currentIndex, sessionQueue.length - 1);
  const currentCard = sessionQueue[safeCardIndex] ?? null;
  const canGoPrev = sessionQueue.length > 1 && safeCardIndex > 0;
  const canGoNext = sessionQueue.length > 1 && safeCardIndex < sessionQueue.length - 1;

  const resetCardViewState = useCallback(() => {
    stopWordPronunciation();
    setIsFlipped(false);
    setShowContextSentence(false);
  }, []);

  const setSrsFilter = useCallback(
    (nextFilter: VocabFilterKey) => {
      resetCardViewState();
      setSrsFilterState(nextFilter);
      const ids = buildDueQueueIds(cards, nextFilter);
      setQueueIds(ids);
      setCurrentIndex(0);
      setSessionTotal(ids.length);
      setSessionCompleted(0);
    },
    [cards, buildDueQueueIds, resetCardViewState],
  );

  const restartDueSession = useCallback(() => {
    resetCardViewState();
    const ids = buildDueQueueIds(cards, srsFilter);
    setQueueIds(ids);
    setCurrentIndex(0);
    setSessionTotal(ids.length);
    setSessionCompleted(0);
  }, [cards, srsFilter, buildDueQueueIds, resetCardViewState]);

  const practiceAllCards = useCallback(() => {
    resetCardViewState();
    const now = Date.now();
    const ids = cards
      .filter((card) => matchesFilter(card, srsFilter === 'due' ? 'all' : srsFilter, now))
      .map((card) => card.id);
    setQueueIds(ids);
    setCurrentIndex(0);
    setSessionTotal(ids.length);
    setSessionCompleted(0);
  }, [cards, srsFilter, resetCardViewState]);

  const flipCard = useCallback(() => {
    setIsFlipped((prev) => !prev);
  }, []);

  const toggleContextSentence = useCallback(() => {
    setShowContextSentence((prev) => !prev);
  }, []);

  const goPrevCard = useCallback(() => {
    if (safeCardIndex <= 0) return;
    resetCardViewState();
    setCurrentIndex(safeCardIndex - 1);
  }, [safeCardIndex, resetCardViewState]);

  const goNextCard = useCallback(() => {
    if (safeCardIndex >= sessionQueue.length - 1) return;
    resetCardViewState();
    setCurrentIndex(safeCardIndex + 1);
  }, [safeCardIndex, sessionQueue.length, resetCardViewState]);

  const rateCurrentCard = useCallback(
    async (rating: SrsRating) => {
      if (!currentCard) return;
      resetCardViewState();

      const updated = applySrsRating(currentCard, rating);
      await putVocabCard(updated);
      onMutated?.();

      setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));

      if (rating === 'forgot') {
        // Move forgotten card to the end of the session queue so user sees it again
        setQueueIds((prev) => {
          const withoutTarget = prev.filter((id) => id !== updated.id);
          return [...withoutTarget, updated.id];
        });
        setCurrentIndex((prev) => {
          const remainingCount = Math.max(1, sessionQueue.length);
          return Math.min(prev, remainingCount - 1);
        });
      } else {
        setQueueIds((prev) => prev.filter((id) => id !== updated.id));
        setCurrentIndex((prev) => {
          const nextLength = Math.max(0, sessionQueue.length - 1);
          return nextLength === 0 ? 0 : Math.min(prev, nextLength - 1);
        });
        setSessionCompleted((prev) => prev + 1);
      }
    },
    [currentCard, sessionQueue.length, resetCardViewState, onMutated],
  );

  const isTermInContextSaved = useCallback(
    (term: string, contextSentence: string): boolean => {
      const id = buildVocabCardId(term, contextSentence);
      return cardById.has(id);
    },
    [cardById],
  );

  const toggleSaveFromLookup = useCallback(
    async (
      result: WordLookupResult,
      contextSentence: string,
      fallbackIpa = '',
    ): Promise<boolean> => {
      const id = buildVocabCardId(result.word, contextSentence);
      if (cardById.has(id)) {
        await deleteVocabCard(id);
        onMutated?.();
        setCards((prev) => prev.filter((c) => c.id !== id));
        setQueueIds((prev) => prev.filter((qId) => qId !== id));
        onNotify(`Đã bỏ lưu từ "${result.word}" khỏi kho từ vựng.`);
        return false;
      }

      const saved = await upsertVocabCard({
        term: result.word,
        ipa: result.ipa || fallbackIpa,
        partOfSpeech: result.partOfSpeech,
        contextualMeaning: result.contextualMeaning,
        contextSentence,
        example: result.example,
        category: result.category,
        domainLabel: result.domainLabel,
        isMedicalTerm: result.isMedicalTerm,
        medicalBreakdown: result.medicalBreakdown,
      });
      onMutated?.();

      setCards((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
      setQueueIds((prev) => {
        if (prev.includes(saved.id)) return prev;
        setSessionTotal((total) => total + 1);
        return [...prev, saved.id];
      });
      onNotify(`Đã lưu "${saved.term}" vào Kho từ vựng (SRS).`);
      return true;
    },
    [cardById, onNotify, onMutated],
  );

  const addManualTerm = useCallback(
    async (term: string, contextSentence: string): Promise<VocabCard> => {
      const cleanTerm = term.trim();
      const cleanContext = contextSentence.trim();
      const lookup = await lookupWordInContext(cleanTerm, cleanContext);

      const saved = await upsertVocabCard({
        term: lookup.word || cleanTerm,
        ipa: lookup.ipa,
        partOfSpeech: lookup.partOfSpeech,
        contextualMeaning: lookup.contextualMeaning,
        contextSentence: cleanContext,
        example: lookup.example,
        category: lookup.category,
        domainLabel: lookup.domainLabel,
        isMedicalTerm: lookup.isMedicalTerm,
        medicalBreakdown: lookup.medicalBreakdown,
      });
      onMutated?.();

      setCards((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
      setQueueIds((prev) => {
        if (prev.includes(saved.id)) return prev;
        setSessionTotal((total) => total + 1);
        return [saved.id, ...prev];
      });
      onNotify(`Đã thêm "${saved.term}" vào Kho từ vựng.`);
      return saved;
    },
    [onNotify, onMutated],
  );

  const saveGeneratedCards = useCallback(
    async (inputs: VocabCardInput[]): Promise<VocabCard[]> => {
      if (inputs.length === 0) return [];
      const savedList = await upsertVocabCardsPreserveSRS(inputs);
      if (savedList.length === 0) return [];
      onMutated?.();

      const savedIds = new Set(savedList.map((card) => card.id));
      const now = Date.now();

      setCards((prev) => {
        const remaining = prev.filter((card) => !savedIds.has(card.id));
        return [...savedList, ...remaining];
      });

      const dueMatchingIds = savedList
        .filter((card) => isCardDue(card, now) && matchesFilter(card, srsFilter, now))
        .map((card) => card.id);

      if (dueMatchingIds.length > 0) {
        setQueueIds((prev) => {
          const existingSet = new Set(prev);
          const toAdd = dueMatchingIds.filter((id) => !existingSet.has(id));
          if (toAdd.length === 0) return prev;
          setSessionTotal((total) => total + toAdd.length);
          return [...toAdd, ...prev];
        });
      }

      onNotify(`Đã lưu ${savedList.length} thẻ từ vựng vào Kho (SRS).`);
      return savedList;
    },
    [srsFilter, onNotify, onMutated],
  );

  const removeCard = useCallback(
    async (cardId: string) => {
      const target = cardById.get(cardId);
      await deleteVocabCard(cardId);
      onMutated?.();
      setCards((prev) => prev.filter((c) => c.id !== cardId));
      setQueueIds((prev) => prev.filter((id) => id !== cardId));
      if (target) {
        onNotify(`Đã xóa "${target.term}" khỏi kho từ vựng.`);
      }
    },
    [cardById, onNotify, onMutated],
  );

  const playCardUsAudio = useCallback(async (card: VocabCard) => {
    await playUsWord(card.term, `${card.id}:us`);
  }, []);

  const playExampleUsAudio = useCallback(
    async (cardId: string, sentence: string, rate: SentencePlaybackRate = 1.0) => {
      await playUsSentence(sentence, rate, `${cardId}:example`);
    },
    [],
  );

  return {
    cards,
    isLoaded,
    dueCount,
    srsFilter,
    setSrsFilter,
    sessionQueue,
    sessionTotal,
    sessionCompleted,
    currentCardIndex: safeCardIndex,
    canGoPrev,
    canGoNext,
    currentCard,
    isFlipped,
    showContextSentence,
    audioState,
    flipCard,
    toggleContextSentence,
    goPrevCard,
    goNextCard,
    rateCurrentCard,
    restartDueSession,
    practiceAllCards,
    isTermInContextSaved,
    toggleSaveFromLookup,
    addManualTerm,
    saveGeneratedCards,
    removeCard,
    playCardUsAudio,
    playExampleUsAudio,
    reload,
  };
}
