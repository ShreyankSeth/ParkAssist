/**
 * @file useDebounce.js
 * @description Custom React hook to debounce rapidly changing values (such as search inputs).
 * Prevents excessive filtering or API calls on every keystroke.
 */

import { useState, useEffect } from 'react';

export function useDebounce(value, delay = 300) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}
