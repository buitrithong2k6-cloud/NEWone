import { useCallback, useEffect, useState } from 'react';

interface GlobalSelectionState {
  selectedText: string | null;
  contextSentence: string | null;
  clearSelection: () => void;
}

export function useGlobalTextSelection(enabled: boolean = true): GlobalSelectionState {
  const [selectedText, setSelectedText] = useState<string | null>(null);
  const [contextSentence, setContextSentence] = useState<string | null>(null);

  const clearSelection = useCallback(() => {
    setSelectedText(null);
    setContextSentence(null);
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setSelectedText(null);
      setContextSentence(null);
      return;
    }

    let timer: number | null = null;

    const handleSelectionChange = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }

      timer = window.setTimeout(() => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed) {
          return;
        }

        const rawText = selection.toString();

        // 1. Block Vietnamese diacritics
        const vietnameseRegex = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
        if (vietnameseRegex.test(rawText)) {
          return;
        }

        // 2. Check restricted areas for both anchorNode and focusNode
        const checkNodeRestricted = (node: Node | null): boolean => {
          if (!node) return false;
          let element: HTMLElement | null =
            node.nodeType === Node.ELEMENT_NODE
              ? (node as HTMLElement)
              : node.parentElement;

          while (element) {
            const tagName = element.tagName?.toLowerCase();
            if (
              tagName === 'input' ||
              tagName === 'textarea' ||
              element.getAttribute('contenteditable') === 'true' ||
              element.getAttribute('data-no-lookup') === 'true' ||
              element.closest('[data-no-lookup="true"]') ||
              element.closest('[role="dialog"]') ||
              element.closest('.word-lookup-modal')
            ) {
              return true;
            }
            element = element.parentElement;
          }
          return false;
        };

        if (checkNodeRestricted(selection.anchorNode) || checkNodeRestricted(selection.focusNode)) {
          return;
        }

        // 3. Clean up IPA characters & extra punctuation
        const withoutIpa = rawText
          .replace(/\/[^\/\n]+\//g, '')
          .replace(/[ˈˌːɪʊəɛæɑɔʌɜʃʒθðŋ]/g, '');

        const cleaned = withoutIpa
          .replace(/^[^a-zA-Z0-9'’]+|[^a-zA-Z0-9'’]+$/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        if (!cleaned || cleaned.length > 60 || !/[a-zA-Z]/.test(cleaned)) {
          return;
        }

        const words = cleaned.split(/\s+/).filter(Boolean);
        if (words.length < 1 || words.length > 8) {
          return;
        }

        let sentence = '';
        const anchorNode = selection.anchorNode;
        if (anchorNode) {
          const parentEl =
            anchorNode.nodeType === Node.ELEMENT_NODE
              ? (anchorNode as HTMLElement)
              : anchorNode.parentElement;
          const fullText = parentEl?.textContent || '';
          if (fullText.length > 0) {
            sentence = fullText.slice(0, 220).trim();
          }
        }

        setSelectedText(cleaned);
        setContextSentence(sentence || cleaned);
      }, 180);
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [enabled]);

  return {
    selectedText,
    contextSentence,
    clearSelection,
  };
}
