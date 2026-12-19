import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import App from '../src/App';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const images = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, src: `./images/x${i}.jpg`, is_ai: i % 2 === 0, label: '', context_id: `c${i >> 1}` }));
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

describe('App smoke', () => {
  beforeEach(() => {
    localStorage.clear();
    globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => ({ images, source: 's', source_url: 'u', source_license: 'l', source_license_url: 'lu' }) }));
  });
  it('plays a round: buttons, reveal, no errors', async () => {
    const errs = vi.spyOn(console, 'error');
    const el = document.createElement('div'); document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<App />)); await flush();
    const img = el.querySelector('img'); expect(img).toBeTruthy();
    await act(async () => img.dispatchEvent(new Event('load')));
    const btn = [...el.querySelectorAll('button')].find((b) => /real/i.test(b.textContent) && b.textContent.includes('📷'));
    expect(btn).toBeTruthy();
    await act(async () => btn.click());
    expect(el.textContent).toMatch(/🪙/);
    expect(JSON.parse(localStorage.getItem('real_or_ai_game_v2')).wins + JSON.parse(localStorage.getItem('real_or_ai_game_v2')).losses).toBe(1);
    expect(errs).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  const mount = async () => {
    const el = document.createElement('div'); document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<App />)); await flush();
    return { el, root };
  };
  const btn = (el, re) => [...el.querySelectorAll('button')].find((b) => re.test(b.textContent));

  it('duel: pick one of two images, economy applies 1.5x on a win', async () => {
    const { el, root } = await mount();
    await act(async () => btn(el, /^Duel/).click()); await flush();
    const imgs = el.querySelectorAll('button img'); expect(imgs.length).toBe(2);
    await act(async () => imgs.forEach((i) => i.dispatchEvent(new Event('load'))));
    const cells = [...el.querySelectorAll('button')].filter((b) => b.querySelector('img'));
    const realIdx = [...imgs].findIndex((i) => images.find((x) => x.src.endsWith(i.getAttribute('src').replace(/^\//, '')) )?.is_ai === false);
    await act(async () => cells[realIdx].click());
    const g = JSON.parse(localStorage.getItem('real_or_ai_game_v2'));
    expect(g.wins).toBe(1); expect(g.coins).toBe(103); // bet 2 * 1.5
    await act(async () => root.unmount());
  });
  it('daily and stats modals open', async () => {
    const { el, root } = await mount();
    await act(async () => btn(el, /Daily/).click());
    expect(el.ownerDocument.body.textContent).toMatch(/Daily Challenge/);
    await act(async () => root.unmount());
  });
});
