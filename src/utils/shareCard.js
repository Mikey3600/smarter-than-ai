// 1080x1350 share image drawn on a canvas (no assets, no network).
export function drawShareCard({ name, title, level, coins, acc, best, label }) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 1080, 1350); bg.addColorStop(0, '#0b1020'); bg.addColorStop(1, '#000');
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 4; g.strokeRect(40, 40, 1000, 1270);
  g.textAlign = 'center'; g.fillStyle = '#9ca3af'; g.font = '700 44px monospace'; g.fillText('REAL or AI?', 540, 150);
  g.fillStyle = '#fbbf24'; g.font = '700 64px monospace';
  const words = title.split(' '); const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).length > 22) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  lines.push(cur); lines.slice(0, 3).forEach((l, i) => g.fillText(l, 540, 330 + i * 80));
  g.fillStyle = '#fff'; g.font = '900 300px monospace'; g.fillText(String(level), 540, 760);
  g.fillStyle = '#9ca3af'; g.font = '700 40px monospace'; g.fillText(label.level, 540, 830);
  const stats = [[`🪙 ${coins}`, label.coins], [`${acc}%`, label.acc], [`🔥 ${best}`, label.best]];
  stats.forEach(([v, l], i) => {
    const x = 220 + i * 320; g.fillStyle = '#fff'; g.font = '700 56px monospace'; g.fillText(v, x, 990);
    g.fillStyle = '#6b7280'; g.font = '500 30px monospace'; g.fillText(l, x, 1040);
  });
  g.fillStyle = '#e5e7eb'; g.font = '700 44px monospace'; g.fillText(`@${name || 'Player'}`, 540, 1170);
  g.fillStyle = '#6b7280'; g.font = '500 32px monospace'; g.fillText(label.cta, 540, 1250);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}
export async function shareBlob(blob, text, filename = 'real-or-ai.png') {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return 'shared'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000); return 'downloaded';
}
