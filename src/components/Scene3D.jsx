import { lazy, Suspense, useEffect, useState, Component, memo } from 'react';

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
  return on;
}

export const RobotSlot = memo(function RobotSlot({ mood, streak, fallback, onReady, onError }) {
  return (
    <Boundary fallback={fallback} onError={onError}>
      <Suspense fallback={fallback}>
        <div className="w-20 h-20 shrink-0"><Robot3D mood={mood} streak={streak} onReady={onReady} onError={onError} /></div>
      </Suspense>
    </Boundary>
  );
});

export const BackgroundSlot = memo(function BackgroundSlot({ mood, streak }) {
  const weak = (navigator.hardwareConcurrency || 8) <= 4;
  if (weak) return null;
  return <Boundary fallback={null}><Suspense fallback={null}><ShaderBG mood={mood} streak={streak} /></Suspense></Boundary>;
});
