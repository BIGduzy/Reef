import { useCallback, useEffect, useState } from "react";

// How long a notice stays, in milliseconds.
const SHOWN_MS = 3000;

/**
 * Short message over the diagram that goes away by itself
 *
 * Showing it again makes it stay longer.
 *
 * @returns {{notice: string|null, showNotice: (text: string) => void, hideNotice: () => void}} Message
 * that is shown (if any), and functions that show one and take it away
 */
export function useNotice() {
  // Each time a message is shown makes a new object, which starts the time over.
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!shown) return undefined;
    const timer = setTimeout(() => setShown(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [shown]);
  const showNotice = useCallback((text) => setShown({ text }), []);
  const hideNotice = useCallback(() => setShown(null), []);
  return { notice: shown?.text ?? null, showNotice, hideNotice };
}
