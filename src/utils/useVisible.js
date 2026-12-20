import { useEffect, useState } from 'react';
// true while the tab is visible; used to pause 3D loops and CSS animation when hidden.
export function usePageVisible() {
  const [v, setV] = useState(() => (typeof document === 'undefined' ? true : !document.hidden));
  useEffect(() => {
    const on = () => { setV(!document.hidden); document.documentElement.toggleAttribute('data-hidden', document.hidden); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return v;
}
