const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export default function StatsModal({ t, game, onClose, onCard }) {
  const rows = [
    [t.statsAcc, `${pct(game.wins, game.wins + game.losses)}%`],
    [t.statsAI, `${game.aiCaught || 0}/${game.aiSeen || 0} (${pct(game.aiCaught, game.aiSeen)}%)`],
    [t.statsReal, `${game.realCaught || 0}/${game.realSeen || 0} (${pct(game.realCaught, game.realSeen)}%)`],
    [t.statsBest, `🔥 ${game.bestStreak}`],
    [t.statsBoss, game.bossWins || 0],
  ];
  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-xl border border-[#262626] bg-neutral-950 p-5 space-y-3 font-mono" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-sm font-bold">{t.statsTitle}</h2>
        <dl className="space-y-2 text-sm">
          {rows.map(([k, v]) => (<div key={k} className="flex justify-between"><dt className="text-neutral-400">{k}</dt><dd className="font-bold">{v}</dd></div>))}
        </dl>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onCard} className="flex-1 py-2 rounded-lg bg-white text-black text-xs font-bold cursor-pointer">{t.card}</button>
          <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border border-[#262626] text-xs font-bold cursor-pointer">{t.close}</button>
        </div>
      </div>
    </div>
  );
}
