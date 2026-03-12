import { useCallback, useEffect, useState } from "react";
import {
  fetchQuizbookById,
  fetchQuizbooks,
  fetchQuizbooksPaginated,
  fetchSavedQuizbooks,
  fetchUserQuizbooks,
} from "../api/supabaseApi";
import type { Quizbook } from "../models/quizbook";

export function useQuizbookList() {
  const [quizbooks, setQuizbooks] = useState<Quizbook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setQuizbooks(await fetchQuizbooks());
    } catch (e) {
      setError(e instanceof Error ? e.message : "quizbook load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { quizbooks, loading, error, refresh, setQuizbooks };
}

export function useQuizbookSearch(userId?: string) {
  const [items, setItems] = useState<Quizbook[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [type, setType] = useState<"official" | "all" | "my">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchType, setSearchType] = useState<"title" | "category" | "creator">("title");
  const [error, setError] = useState("");

  const search = useCallback(
    async (input: {
      type: "official" | "all" | "my";
      query?: string;
      searchType?: "title" | "category" | "creator";
    }) => {
      setError("");
      setLoading(true);
      try {
        const response = await fetchQuizbooksPaginated({
          page: 0,
          pageSize: 20,
          type: input.type,
          userId,
          searchQuery: input.query,
          searchType: input.searchType,
        });
        setItems(response.quizbooks);
        setHasMore(response.hasMore);
        setPage(0);
        setType(input.type);
        setSearchQuery(input.query ?? "");
        setSearchType(input.searchType ?? "title");
      } catch (e) {
        setItems([]);
        setHasMore(false);
        setError(e instanceof Error ? e.message : "quizbook search failed");
      } finally {
        setLoading(false);
      }
    },
    [userId]
  );

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;
    setError("");
    setLoadingMore(true);
    const next = page + 1;
    try {
      const response = await fetchQuizbooksPaginated({
        page: next,
        pageSize: 20,
        type,
        userId,
        searchQuery,
        searchType,
      });
      setItems((prev) => [...prev, ...response.quizbooks]);
      setHasMore(response.hasMore);
      setPage(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "quizbook load more failed");
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loading, loadingMore, page, searchQuery, searchType, type, userId]);

  const refresh = useCallback(async () => {
    await search({ type, query: searchQuery, searchType });
  }, [search, searchQuery, searchType, type]);

  const loadSaved = useCallback(async (ids: string[]) => {
    setLoading(true);
    setItems(await fetchSavedQuizbooks(ids));
    setLoading(false);
  }, []);

  const addById = useCallback(async (id: string) => fetchQuizbookById(id), []);

  const loadMine = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setItems(await fetchUserQuizbooks(userId));
    setLoading(false);
  }, [userId]);

  return {
    items,
    loading,
    loadingMore,
    hasMore,
    error,
    search,
    loadMore,
    refresh,
    loadSaved,
    addById,
    loadMine,
  };
}
