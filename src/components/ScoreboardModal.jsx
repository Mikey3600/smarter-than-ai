export default function ScoreboardModal({ t, scoreboard, onClose }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-[#262626] bg-neutral-950 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#262626] pb-3">
          <h2 className="font-mono text-sm font-bold text-white">{t.scoreboardTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-white font-mono text-xs px-2 py-1 rounded border border-[#262626] cursor-pointer"
          >
            ✕
          </button>
        </div>

        {scoreboard.length === 0 ? (
          <p className="text-sm text-neutral-400 py-6 text-center">{t.scoreboardEmpty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="text-neutral-500 border-b border-[#262626]">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">{t.colPlayer}</th>
                  <th className="py-2 px-2 text-right">{t.colCorrect}</th>
                  <th className="py-2 px-2 text-right">{t.colStreak}</th>
                  <th className="py-2 pl-2 text-right">{t.colTrolled}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]/60">
                {scoreboard.map((row, idx) => (
                  <tr key={row.playerName} className="text-neutral-200">
                    <td className="py-2.5 pr-2 text-neutral-500">{idx + 1}</td>
                    <td className="py-2.5 pr-2 font-semibold truncate max-w-[140px]">
                      {row.playerName}
                    </td>
                    <td className="py-2.5 px-2 text-right text-emerald-400">{row.correctCount}</td>
                    <td className="py-2.5 px-2 text-right text-neutral-300">{row.bestStreak}</td>
                    <td className="py-2.5 pl-2 text-right text-amber-400">{row.trolledCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
