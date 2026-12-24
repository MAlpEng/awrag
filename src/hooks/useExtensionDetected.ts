"use client";

import { useEffect, useState } from "react";

const MARKER_ID = "awrag-extension-active";

/**
 * Detects whether the awRAG browser extension is active on the current page.
 *
 * The extension's content script injects a `<meta id="awrag-extension-active">`
 * marker into `document.head` on initialization. This hook checks for that
 * marker on mount and observes `document.head` so detection stays live if the
 * marker is added or removed after the component renders.
 *
 * Returns `false` during SSR / first paint and updates once on the client.
 */
export function useExtensionDetected(): boolean {
  const [detected, setDetected] = useState(false);

  useEffect(() => {
    const isSupported = typeof MutationObserver !== "undefined" && typeof document !== "undefined";
    if (!isSupported) return;

    const update = () => {
      setDetected(!!document.getElementById(MARKER_ID));
    };

    update();

    const observer = new MutationObserver(update);
    observer.observe(document.head, { childList: true, subtree: false });

    return () => observer.disconnect();
  }, []);

  return detected;
}
