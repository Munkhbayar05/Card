import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ApiError, cardsApi } from '@/api/cards-api';
import type { Card, CardLimits } from '@/types/card';

type CardsState = {
  cards: Card[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  getCard: (id: string) => Card | undefined;
  /** Optimistic: the UI flips at once and rolls back if the server refuses. */
  toggleFreeze: (id: string) => Promise<void>;
  updateLimits: (id: string, patch: Partial<CardLimits>) => Promise<void>;
};

const CardsContext = createContext<CardsState | null>(null);

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return 'Сүлжээний алдаа гарлаа. Дахин оролдоно уу.';
}

export function CardsProvider({ children }: { children: ReactNode }) {
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCards(await cardsApi.listCards());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load: state is only set in the promise callbacks, not synchronously in the effect.
  useEffect(() => {
    cardsApi
      .listCards()
      .then(setCards)
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);

  const replace = (updated: Card) =>
    setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));

  const toggleFreeze = useCallback(
    async (id: string) => {
      const current = cards.find((c) => c.id === id);
      if (!current || current.status === 'blocked') return;
      const next = current.status === 'frozen' ? 'active' : 'frozen';
      replace({ ...current, status: next });
      try {
        replace(await cardsApi.setStatus(id, next));
      } catch (e) {
        replace(current);
        throw e;
      }
    },
    [cards],
  );

  const updateLimits = useCallback(async (id: string, patch: Partial<CardLimits>) => {
    replace(await cardsApi.updateLimits(id, patch));
  }, []);

  const getCard = useCallback((id: string) => cards.find((c) => c.id === id), [cards]);

  const value = useMemo(
    () => ({ cards, loading, error, refresh, getCard, toggleFreeze, updateLimits }),
    [cards, loading, error, refresh, getCard, toggleFreeze, updateLimits],
  );

  return <CardsContext.Provider value={value}>{children}</CardsContext.Provider>;
}

export function useCards(): CardsState {
  const ctx = useContext(CardsContext);
  if (!ctx) throw new Error('useCards must be used inside <CardsProvider>');
  return ctx;
}
