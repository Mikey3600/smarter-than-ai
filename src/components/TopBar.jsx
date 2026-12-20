import { LANGUAGES, LANG_LABELS } from '../data/i18n';

export default function TopBar({ lang, setLang, t, onOpenScoreboard, onOpenRules }) {
  return (
    <header className="w-full border-b border-[#262626] bg-black/95 sticky top-0 z-20">
      <div className="max-w-4xl mx-auto px-3 py-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-block w-2 h-2 rounded-xs bg-white shrink-0" />
          <h1 className="font-mono text-xs sm:text-sm font-bold tracking-tight text-white truncate hidden min-[430px]:block">
            {t.title}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          <div className="flex items-center rounded-md border border-[#262626] bg-neutral-950 p-0.5">
            {LANGUAGES.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-2.5 min-h-[40px] text-[11px] font-mono rounded-sm transition-colors cursor-pointer ${
                  lang === code
                    ? 'bg-white text-black font-semibold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {LANG_LABELS[code]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenScoreboard}
            className="px-3 min-h-[44px] text-xs font-mono rounded-md border border-[#262626] bg-neutral-950 text-neutral-200 hover:border-neutral-500 transition-colors cursor-pointer"
          >
            {t.scoreboard}
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            aria-label={t.rulesTitle}
            title={t.rulesTitle}
            className="w-11 h-11 flex items-center justify-center text-xs font-mono rounded-md border border-[#262626] bg-neutral-950 text-neutral-400 hover:text-white hover:border-neutral-500 transition-colors cursor-pointer"
          >
            ?
          </button>
        </div>
      </div>
    </header>
  );
}
