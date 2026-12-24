import { useState, useEffect, useRef, useCallback } from 'react';
import { SessionStateManager, type LiveSessionState } from '../utils/session-state-manager';

const createDefaults = (): LiveSessionState => ({
  expandedDocs: new Set(),
  selectedChunks: new Map(),
  expandedChunks: new Set(),
  expandedSummaries: new Set(),
  manualQuery: '',
  docsOnly: false,
  aiAnswer: '',
  projectSelectorExpanded: false,
  results: null,
});

export function useSidePanelSession() {
  const [state, setStateRaw] = useState<LiveSessionState>(createDefaults);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Mirror of `state` readable from the (non-React) flush handler closure
  // so the content script can trigger an awaited final save before unmount.
  const stateRef = useRef<LiveSessionState>(state);
  // Mirror of `hydrated` so the flush handler closure (registered once) can
  // read the current value without re-registering on every hydration toggling.
  const hydratedRef = useRef(false);
  // Tracks whether the one-time restore-from-storage has completed.
  // Until this is true, consumers should treat `state` as provisional and
  // avoid clobbering it. The seeding logic in SidePanel uses this to defer
  // any seed-from-prop decision until hydration has resolved, so persisted
  // storage (the source of truth on reopen) always wins over the prop.
  const [hydrated, setHydrated] = useState(false);

  // Keep stateRef in sync with state so the flush handler always reads latest.
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Keep hydratedRef in sync with hydrated.
  useEffect(() => {
    hydratedRef.current = hydrated;
  }, [hydrated]);

  // Register an awaitable flush handler that the content script calls before
  // root.unmount(). This guarantees the final save lands in storage before
  // the React tree tears down — React cleanups are synchronous and can't
  // await the async chrome.storage.local.set, so the unmount-flush path is
  // the unreliable default; this registered handler is the authoritative
  // path. Registered once on mount, deregistered on unmount.
  useEffect(() => {
    const handler = async (): Promise<void> => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      // Only persist after hydration — before hydration, state is defaults
      // and writing would clobber the user's saved session.
      if (hydratedRef.current) {
        await SessionStateManager.saveState(stateRef.current);
      }
    };
    SessionStateManager.registerFlushHandler(handler);
    return () => {
      SessionStateManager.registerFlushHandler(null);
    };
  }, []);

  // Hydrate from storage on mount (one-time)
  useEffect(() => {
    let cancelled = false;
    SessionStateManager.loadState().then(restored => {
      if (cancelled) return;
      setStateRaw(restored);
      setHydrated(true);
    });
    return () => { cancelled = true; };
  }, []);

  // Single unified persist effect — watches the entire state object
  useEffect(() => {
    // Don't save until hydration completes — otherwise the first paint
    // (defaults, including results: null) would write over the user's
    // persisted session before loadState() resolves.
    if (!hydrated) return;

    // Debounced save of entire state atomically
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      SessionStateManager.saveState(state);
    }, 300);

    // Unmount: flush immediately, no debounce. This is fire-and-forget
    // (React cleanups can't be async) — the authoritative unmount flush is
    // the registered handler invoked by content/index.ts:closeSidePanel.
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = null;
      SessionStateManager.saveState(state);
    };
  }, [state, hydrated]);

  const setState = useCallback(
    (updater: (prev: LiveSessionState) => LiveSessionState) => {
      setStateRaw(prev => {
        const next = updater(prev);
        // Ensure Sets and Maps are always fresh instances to trigger re-renders
        return next;
      });
    },
    []
  );

  const clearSession = useCallback(async () => {
    await SessionStateManager.clearState();
    setStateRaw(createDefaults());
  }, []);

  // Clear search-dependent fields (including the results array) but preserve
  // docsOnly + manualQuery + projectSelectorExpanded.
  const resetForNewSearch = useCallback(() => {
    setStateRaw(prev => ({
      expandedDocs: new Set(),
      selectedChunks: new Map(),
      expandedChunks: new Set(),
      expandedSummaries: new Set(),
      manualQuery: prev.manualQuery,
      docsOnly: prev.docsOnly,
      aiAnswer: '',
      projectSelectorExpanded: prev.projectSelectorExpanded,
      results: null,
    }));
  }, []);

  return { state, setState, clearSession, resetForNewSearch, hydrated };
}
