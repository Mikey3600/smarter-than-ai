import { lazy, Suspense, useEffect, useRef, useState, Component, memo } from 'react';
import { usePageVisible } from '../utils/useVisible';

const Robot3D = lazy(() => import('./Robot3D'));
const ShaderBG = lazy(() => import('./ShaderBG'));

class Boundary extends Component {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(error) { this.props.onError?.(error); }
  render() { return this.state.bad ? this.props.fallback : this.props.children; }
}

export function canUse3D() {
  try {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    if (new URLSearchParams(window.location.search).has('no3d')) return false;
    if ((navigator.hardwareConcurrency || 8) <= 4 || navigator.connection?.saveData) return false;
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

// 3D mounts only after first paint + a short idle delay, so the first round is never blocked.
export function useDeferred3D(ready) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => setOn(canUse3D()), 1200);
    return () => clearTimeout(id);
  }, [ready]);
  // Poor frame rate for ~2s while 3D is on -> drop to 2D for the rest of the session.
  const poor = useRef(false);
  useEffect(() => {
    if (!on || typeof requestAnimationFrame === 'undefined') return undefined;
    let raf; let last = 0; let slowMs = 0; let start = 0; let dead = false;
    const tick = (now) => {
      if (dead) return;
      if (!start) start = now;
      if (document.hidden) { last = 0; start = now; slowMs = 0; }
      else if (last) { const dt = now - last; if (dt > 50 && dt < 1000) slowMs += dt; }
      last = now;
      if (slowMs > 2000) { poor.current = true; setOn(false); return; }
      if (now - start < 6000) raf = requestAnimationFrame(tick); // monitor the first ~6s only
    };
    raf = requestAnimationFrame(tick);
    return () => { dead = true; cancelAnimationFrame(raf); };
  }, [on]);
  return on && !poor.current;
}

export const RobotSlot = memo(function RobotSlot({ mood, streak, fallback, onReady, onError }) {
  return (
    <Boundary fallback={fallback} onError={onError}>
      <Suspense fallback={fallback}>
        <div className="w-full h-full"><Robot3D mood={mood} streak={streak} onReady={onReady} onError={onError} /></div>
      </Suspense>
    </Boundary>
  );
});

export const BackgroundSlot = memo(function BackgroundSlot({ mood, streak }) {
  const weak = (navigator.hardwareConcurrency || 8) <= 4;
  if (weak) return null;
  return <Boundary fallback={null}><Suspense fallback={null}><ShaderBG mood={mood} streak={streak} /></Suspense></Boundary>;
});
