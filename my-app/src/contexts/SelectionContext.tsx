import React, {
  createContext,
  useMemo,
  useState,
  useRef,
  useCallback,
  useContext,
  ReactNode,
  Dispatch,
  SetStateAction,
  MutableRefObject,
} from 'react';

export interface SelectedWord {
  chunkIndex: number;
  wordIndex: number;
}

export interface PhraseSelection {
  start: SelectedWord;
  end: SelectedWord | null;
  text: string;
}

interface SelectionContextType {
  // Оставлено для совместимости, подсветка тапнутого слова больше не используется
  selectedWord: SelectedWord | null;
  setSelectedWord: Dispatch<SetStateAction<SelectedWord | null>>;

  phraseSelection: PhraseSelection | null;
  setPhraseSelection: Dispatch<SetStateAction<PhraseSelection | null>>;
  clearPhraseSelection: () => void;

  // true, если текущее касание попало по слову.
  // Экран читает его, чтобы не переключать шапку и шторку.
  wordTapHandledRef: MutableRefObject<boolean>;
}

interface SelectionProviderProps {
  children: ReactNode;
}

export const SelectionContext = createContext<SelectionContextType | undefined>(undefined);

export function SelectionProvider({ children }: SelectionProviderProps) {
  const [selectedWord, setSelectedWord] = useState<SelectedWord | null>(null);
  const [phraseSelection, setPhraseSelection] = useState<PhraseSelection | null>(null);
  const wordTapHandledRef = useRef<boolean>(false);

  const clearPhraseSelection = useCallback(() => {
    setPhraseSelection(null);
  }, []);

  const value = useMemo<SelectionContextType>(
    () => ({
      selectedWord,
      setSelectedWord,
      phraseSelection,
      setPhraseSelection,
      clearPhraseSelection,
      wordTapHandledRef,
    }),
    [selectedWord, phraseSelection, clearPhraseSelection]
  );

  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function useSelection(): SelectionContextType {
  const context = useContext(SelectionContext);

  if (!context) {
    throw new Error('useSelection must be used inside SelectionProvider');
  }

  return context;
}