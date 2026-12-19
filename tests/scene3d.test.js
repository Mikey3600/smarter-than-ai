import { afterEach, describe, expect, it, vi } from 'vitest';
import { canUse3D } from '../src/components/Scene3D';

const originalHardwareConcurrency = Object.getOwnPropertyDescriptor(navigator, 'hardwareConcurrency');
const originalConnection = Object.getOwnPropertyDescriptor(navigator, 'connection');

function setNavigatorValue(name, value) {
  Object.defineProperty(navigator, name, { configurable: true, value });
}

function restoreNavigatorValue(name, descriptor) {
  if (descriptor) Object.defineProperty(navigator, name, descriptor);
  else delete navigator[name];
}

afterEach(() => {
  vi.restoreAllMocks();
  restoreNavigatorValue('hardwareConcurrency', originalHardwareConcurrency);
  restoreNavigatorValue('connection', originalConnection);
});

describe('3D device support', () => {
  it('uses the 2D fallback on low-core devices without creating a WebGL context', () => {
    setNavigatorValue('hardwareConcurrency', 4);
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');

    expect(canUse3D()).toBe(false);
    expect(getContext).not.toHaveBeenCalled();
  });

  it('uses the 2D fallback when data saver is enabled', () => {
    setNavigatorValue('hardwareConcurrency', 8);
    setNavigatorValue('connection', { saveData: true });
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');

    expect(canUse3D()).toBe(false);
    expect(getContext).not.toHaveBeenCalled();
  });
});
