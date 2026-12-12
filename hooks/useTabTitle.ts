import { useEffect } from 'react';

/**
 * Keeps the browser tab at "<title> · CO-HR". Next.js writes the default title from the layout's
 * metadata, sometimes well after the page has rendered, so put ours back whenever that happens.
 */
export function useTabTitle(title: string) {
  useEffect(() => {
    const want = title ? `${title} · CO-HR` : 'CO-HR';
    const apply = () => {
      if (document.title !== want) document.title = want;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true
    });
    return () => observer.disconnect();
  }, [title]);
}
