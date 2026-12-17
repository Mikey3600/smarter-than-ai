import { useState } from 'react';

export default function OnboardingCard({ t, initialName = '', onStart, isModal = false, onClose }) {
  const [name, setName] = useState(initialName);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isModal) {
      onClose?.();
    } else {
      onStart(name.trim() || 'Player');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-lg mx-auto rounded-xl border border-[#262626] bg-neutral-950 p-5 sm:p-6 space-y-5"
    >
      <div className="flex items-center justify-between border-b border-[#262626] pb-3">
        <h2 className="font-mono text-sm sm:text-base font-bold text-white tracking-tight">
          {t.rulesTitle}
        </h2>
        {isModal && (
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-white font-mono text-xs px-2 py-1 rounded border border-[#262626] cursor-pointer"
          >
            ✕
          </button>
        )}
      </div>

      <ul className="space-y-3 text-sm text-neutral-300">
        {t.rulesBullets.map((item, idx) => (
          <li key={idx} className="flex gap-2.5 leading-relaxed">
            <span className="font-mono text-xs text-neutral-500 mt-1 shrink-0">0{idx + 1}</span>
            <p>
              <strong className="text-white font-semibold">{item.label}</strong> {item.text}
            </p>
          </li>
        ))}
      </ul>

      {!isModal && (
        <div className="space-y-2 pt-1">
          <label className="block font-mono text-xs text-neutral-400">{t.nameLabel}</label>
          <input
            type="text"
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.namePlaceholder}
            className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-[#262626] text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-neutral-400"
          />
        </div>
      )}

      <button
        type="submit"
        className="w-full py-3 rounded-lg bg-white text-black font-mono text-sm font-bold hover:bg-neutral-200 active:scale-[0.99] transition-all cursor-pointer"
      >
        {isModal ? t.closeBtn : t.startBtn}
      </button>
    </form>
  );
}
