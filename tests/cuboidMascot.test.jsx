import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import CuboidMascot from '../src/components/CuboidMascot';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function FakeCanvas({ fallback, onReady, onError }) {
  return (
    <>
      <div data-testid="art-fallback">{fallback}</div>
      <button data-testid="canvas-ready" onClick={onReady}>Ready</button>
      <button data-testid="canvas-error" onClick={onError}>Error</button>
    </>
  );
}

describe('CuboidMascot 3D fallback', () => {
  it('keeps the 2D face until ready and restores it after a canvas error', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const visibleFace = () => [...container.querySelectorAll('[aria-label="Cuboid Mascot"]')]
      .filter((face) => !face.closest('[aria-hidden="true"]'));

    await act(async () => {
      root.render(<CuboidMascot compact art={createElement(FakeCanvas)} />);
    });

    expect(visibleFace()).toHaveLength(1);
    expect(container.querySelector('[data-testid="art-fallback"] > div').className)
      .toContain('w-20 h-20 shrink-0');

    await act(async () => container.querySelector('[data-testid="canvas-ready"]').click());
    expect(visibleFace()).toHaveLength(0);

    await act(async () => container.querySelector('[data-testid="canvas-error"]').click());
    expect(visibleFace()).toHaveLength(1);

    await act(async () => root.unmount());
  });
});
