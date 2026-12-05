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
  buildFolderSummaries,
  buildVocabCardId,
  createCustomVocabFolder,
  deleteVocabCard,
  getAllVocabCards,
  getCustomVocabFolders,
  getFolderGroupById,
  isCardDue,
  mergeCardsIntoFolder,
  putVocabCard,
  putVocabCardsBatch,
  resolveCardFolderId,
  upsertVocabCard,
  upsertVocabCardsPreserveSRS,
} from '../services/vocabStorage';
import { WordLookupResult } from '../types/dictionary';
import {
  SrsRating,
  VocabCard,
  VocabCardInput,
  VocabFilterKey,
  VocabFolder,
  VocabFolderGroup,
  VocabFolderSummary,
  VocabSourceType,
} from '../types/vocab';

interface UseVocabVaultOptions {
  onNotify: (message: string) => void;
  onMutated?: () => void;
}

export interface VocabCardSaveOptions {
  folderId?: string;
  sourceType?: VocabSourceType;
  sourceLessonTitle?: string;
}

export interface UseVocabVaultReturn {
  cards: VocabCard[];
  isLoaded: boolean;
  dueCount: number;
  selectedFolderDueCount: number;
  srsFilter: VocabFilterKey;
  setSrsFilter: (filter: VocabFilterKey) => void;
  selectedFolderId: string;
  setSelectedFolderId: (folderId: string) => void;
  customFolders: VocabFolder[];
  folderSummaries: VocabFolderSummary[];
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
    options?: VocabCardSaveOptions,
  ) => Promise<boolean>;
  addManualTerm: (
    term: string,
    contextSentence: string,
    options?: VocabCardSaveOptions,
  ) => Promise<VocabCard>;
  saveGeneratedCards: (
    inputs: VocabCardInput[],
    options?: VocabCardSaveOptions,
  ) => Promise<VocabCard[]>;
  createCustomFolder: (name: string, group: VocabFolderGroup) => VocabFolder | null;
  moveCardToFolder: (cardId: string, folderId: string) => Promise<VocabCard | null>;
  importCardsToFolder: (
    cards: Array<VocabCard | VocabCardInput>,
    folderId: string,
    sourceType?: VocabSourceType,
    sourceLessonTitle?: string,
  ) => Promise<{ addedCards: VocabCard[]; skippedCount: number }>;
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

function matchesFolderFilter(
  card: VocabCard,
  selectedFolderId: string,
  customFolders: VocabFolder[],
): boolean {
  if (!selectedFolderId || selectedFolderId === 'all') {
    return true;
  }
  const resolvedFolderId = resolveCardFolderId(card);
  if (selectedFolderId === 'group:medical') {
    return getFolderGroupById(resolvedFolderId, customFolders) === 'medical';
  }
  if (selectedFolderId === 'group:general') {
    return getFolderGroupById(resolvedFolderId, customFolders) === 'general';
  }
  return resolvedFolderId === selectedFolderId;
}

export function useVocabVault({ onNotify, onMutated }: UseVocabVaultOptions): UseVocabVaultReturn {
  const [cards, setCards] = useState<VocabCard[]>([]);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [srsFilter, setSrsFilterState] = useState<VocabFilterKey>('all');
  const [selectedFolderId, setSelectedFolderIdState] = useState<string>('all');
  const [customFolders, setCustomFolders] = useState<VocabFolder[]>(() => getCustomVocabFolders());
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [sessionTotal, setSessionTotal] = useState<number>(0);
  const [sessionCompleted, setSessionCompleted] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [showContextSentence, setShowContextSentence] = useState<boolean>(false);
  const [audioState, setAudioState] = useState<AudioPlaybackState>({ key: null, phase: 'idle' });

  const buildDueQueueIds = useCallback(
    (
      sourceCards: VocabCard[],
      filter: VocabFilterKey,
      folderId: string,
      customFolderList: VocabFolder[],
    ) => {
      const now = Date.now();
      return sourceCards
        .filter(
          (card) =>
            isCardDue(card, now) &&
            matchesFilter(card, filter, now) &&
            matchesFolderFilter(card, folderId, customFolderList),
        )
        .sort((a, b) => a.nextReviewAt - b.nextReviewAt)
        .map((card) => card.id);
    },
    [],
  );

  const reload = useCallback(async () => {
    const loaded = await getAllVocabCards();
    const latestCustomFolders = getCustomVocabFolders();
    setCards(loaded);
    setCustomFolders(latestCustomFolders);
    const dueIds = buildDueQueueIds(loaded, srsFilter, selectedFolderId, latestCustomFolders);
    setQueueIds(dueIds);
    setCurrentIndex(0);
    setSessionTotal(dueIds.length);
    setSessionCompleted(0);
    setIsFlipped(false);
    setShowContextSentence(false);
    setIsLoaded(true);
  }, [buildDueQueueIds, srsFilter, selectedFolderId]);

  // Load & migrate IndexedDB vocab cards on mount + subscribe to audio engine state
  useEffect(() => {
    let active = true;
    const unsubscribeAudio = subscribeAudioPlayback(setAudioState);

    void getAllVocabCards().then((loaded) => {
      if (!active) return;
      const initialCustomFolders = getCustomVocabFolders();
      setCards(loaded);
      setCustomFolders(initialCustomFolders);
      const initialIds = buildDueQueueIds(loaded, 'all', 'all', initialCustomFolders);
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

  const selectedFolderDueCount = useMemo(() => {
    const now = Date.now();
    return cards.filter(
      (card) =>
        isCardDue(card, now) && matchesFolderFilter(card, selectedFolderId, customFolders),
    ).length;
  }, [cards, selectedFolderId, customFolders]);

  const folderSummaries = useMemo(
    () => buildFolderSummaries(cards, customFolders),
    [cards, customFolders],
  );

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
      const ids = buildDueQueueIds(cards, nextFilter, selectedFolderId, customFolders);
      setQueueIds(ids);
      setCurrentIndex(0);
      setSessionTotal(ids.length);
      setSessionCompleted(0);
    },
    [cards, selectedFolderId, customFolders, buildDueQueueIds, resetCardViewState],
  );

  const setSelectedFolderId = useCallback(
    (nextFolderId: string) => {
      resetCardViewState();
      setSelectedFolderIdState(nextFolderId);
      const ids = buildDueQueueIds(cards, srsFilter, nextFolderId, customFolders);
      setQueueIds(ids);
      setCurrentIndex(0);
      setSessionTotal(ids.length);
      setSessionCompleted(0);
    },
    [cards, srsFilter, customFolders, buildDueQueueIds, resetCardViewState],
  );

  const restartDueSession = useCallback(() => {
    resetCardViewState();
    const ids = buildDueQueueIds(cards, srsFilter, selectedFolderId, customFolders);
    setQueueIds(ids);
    setCurrentIndex(0);
    setSessionTotal(ids.length);
    setSessionCompleted(0);
  }, [cards, srsFilter, selectedFolderId, customFolders, buildDueQueueIds, resetCardViewState]);

  const practiceAllCards = useCallback(() => {
    resetCardViewState();
    const now = Date.now();
    const ids = cards
      .filter(
        (card) =>
          matchesFilter(card, srsFilter === 'due' ? 'all' : srsFilter, now) &&
          matchesFolderFilter(card, selectedFolderId, customFolders),
      )
      .map((card) => card.id);
    setQueueIds(ids);
    setCurrentIndex(0);
    setSessionTotal(ids.length);
    setSessionCompleted(0);
  }, [cards, srsFilter, selectedFolderId, customFolders, resetCardViewState]);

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
      options?: VocabCardSaveOptions,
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
        folderId: options?.folderId,
        sourceType: options?.sourceType ?? 'lookup',
        sourceLessonTitle: options?.sourceLessonTitle,
      });
      onMutated?.();

      setCards((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
      const now = Date.now();
      if (
        isCardDue(saved, now) &&
        matchesFilter(saved, srsFilter, now) &&
        matchesFolderFilter(saved, selectedFolderId, customFolders)
      ) {
        setQueueIds((prev) => {
          if (prev.includes(saved.id)) return prev;
          setSessionTotal((total) => total + 1);
          return [...prev, saved.id];
        });
      }
      onNotify(`Đã lưu "${saved.term}" vào Kho từ vựng (SRS).`);
      return true;
    },
    [cardById, srsFilter, selectedFolderId, customFolders, onNotify, onMutated],
  );

  const addManualTerm = useCallback(
    async (
      term: string,
      contextSentence: string,
      options?: VocabCardSaveOptions,
    ): Promise<VocabCard> => {
      const cleanTerm = term.trim();
      const cleanContext = contextSentence.trim();
      const lookup = await lookupWordInContext(cleanTerm, cleanContext);

      const activeConcreteFolderId =
        selectedFolderId !== 'all' && !selectedFolderId.startsWith('group:')
          ? selectedFolderId
          : undefined;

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
        folderId: options?.folderId ?? activeConcreteFolderId,
        sourceType: options?.sourceType ?? 'manual',
        sourceLessonTitle: options?.sourceLessonTitle,
      });
      onMutated?.();

      setCards((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
      const now = Date.now();
      if (
        isCardDue(saved, now) &&
        matchesFilter(saved, srsFilter, now) &&
        matchesFolderFilter(saved, selectedFolderId, customFolders)
      ) {
        setQueueIds((prev) => {
          if (prev.includes(saved.id)) return prev;
          setSessionTotal((total) => total + 1);
          return [saved.id, ...prev];
        });
      }
      onNotify(`Đã thêm "${saved.term}" vào Kho từ vựng.`);
      return saved;
    },
    [srsFilter, selectedFolderId, customFolders, onNotify, onMutated],
  );

  const saveGeneratedCards = useCallback(
    async (
      inputs: VocabCardInput[],
      options?: VocabCardSaveOptions,
    ): Promise<VocabCard[]> => {
      if (inputs.length === 0) return [];
      const enrichedInputs: VocabCardInput[] = inputs.map((input) => ({
        ...input,
        folderId: input.folderId ?? options?.folderId,
        sourceType: input.sourceType ?? options?.sourceType ?? 'ai-extract',
        sourceLessonTitle: input.sourceLessonTitle ?? options?.sourceLessonTitle,
      }));
      const savedList = await upsertVocabCardsPreserveSRS(enrichedInputs);
      if (savedList.length === 0) return [];
      onMutated?.();

      const savedIds = new Set(savedList.map((card) => card.id));
      const now = Date.now();

      setCards((prev) => {
        const remaining = prev.filter((card) => !savedIds.has(card.id));
        return [...savedList, ...remaining];
      });

      const dueMatchingIds = savedList
        .filter(
          (card) =>
            isCardDue(card, now) &&
            matchesFilter(card, srsFilter, now) &&
            matchesFolderFilter(card, selectedFolderId, customFolders),
        )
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
    [srsFilter, selectedFolderId, customFolders, onNotify, onMutated],
  );

  const createCustomFolder = useCallback(
    (name: string, group: VocabFolderGroup): VocabFolder | null => {
      const cleanName = name.trim();
      if (!cleanName) {
        onNotify('Vui lòng nhập tên thư mục.');
        return null;
      }
      const created = createCustomVocabFolder(cleanName, group);
      setCustomFolders(getCustomVocabFolders());
      onNotify(`Đã tạo thư mục "${created.name}".`);
      return created;
    },
    [onNotify],
  );

  const moveCardToFolder = useCallback(
    async (cardId: string, folderId: string): Promise<VocabCard | null> => {
      const target = cardById.get(cardId);
      const cleanFolderId = folderId.trim();
      if (!target || !cleanFolderId) return null;

      const updated: VocabCard = {
        ...target,
        folderId: cleanFolderId,
        updatedAt: Date.now(),
      };
      await putVocabCard(updated);
      onMutated?.();
      setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));

      if (!matchesFolderFilter(updated, selectedFolderId, customFolders)) {
        setQueueIds((prev) => prev.filter((id) => id !== updated.id));
      }

      onNotify(`Đã chuyển "${updated.term}" sang thư mục mới.`);
      return updated;
    },
    [cardById, selectedFolderId, customFolders, onMutated, onNotify],
  );

  const importCardsToFolder = useCallback(
    async (
      incomingCards: Array<VocabCard | VocabCardInput>,
      folderId: string,
      sourceType: VocabSourceType = 'book-pack',
      sourceLessonTitle?: string,
    ): Promise<{ addedCards: VocabCard[]; skippedCount: number }> => {
      const { mergedCards, addedCards, skippedCount } = mergeCardsIntoFolder(
        cards,
        incomingCards,
        folderId,
        { sourceType, sourceLessonTitle },
      );

      if (addedCards.length > 0) {
        await putVocabCardsBatch(addedCards);
        onMutated?.();
        setCards(mergedCards);

        const now = Date.now();
        const dueMatchingIds = addedCards
          .filter(
            (card) =>
              isCardDue(card, now) &&
              matchesFilter(card, srsFilter, now) &&
              matchesFolderFilter(card, selectedFolderId, customFolders),
          )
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

        onNotify(
          `Đã nạp ${addedCards.length} thẻ vào thư mục${skippedCount > 0 ? ` (bỏ qua ${skippedCount} thẻ trùng)` : ''}.`,
        );
      } else if (skippedCount > 0) {
        onNotify(`Tất cả ${skippedCount} thẻ đã có sẵn trong kho (giữ nguyên tiến độ SRS).`);
      }

      return { addedCards, skippedCount };
    },
    [cards, srsFilter, selectedFolderId, customFolders, onMutated, onNotify],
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
    await playUsWord(card.term, `${card.id}:${card.term}`);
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
    selectedFolderDueCount,
    srsFilter,
    setSrsFilter,
    selectedFolderId,
    setSelectedFolderId,
    customFolders,
    folderSummaries,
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
    createCustomFolder,
    moveCardToFolder,
    importCardsToFolder,
    removeCard,
    playCardUsAudio,
    playExampleUsAudio,
    reload,
  };
}
