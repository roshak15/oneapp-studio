import React, { useState } from 'react';
import { MoveRight, MousePointerClick, ShieldCheck, X } from 'lucide-react';

export const OnboardingModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(() => {
    try {
      return !localStorage.getItem('cmdlab_onboarding_seen');
    } catch {
      return false;
    }
  });
  const [step, setStep] = useState(0);

  const handleClose = () => {
    localStorage.setItem('cmdlab_onboarding_seen', 'true');
    setIsOpen(false);
  };

  const steps = [
    {
      title: 'Přetahujte nebo klikejte bloky',
      desc: 'Přetažením prstem nebo kliknutím vložte bloky z palety do příkazového řádku v terminálu.',
      icon: <MousePointerClick className="w-8 h-8 text-[var(--primary)]" />,
    },
    {
      title: 'Pozor na falešné přepínače',
      desc: 'Každá úloha obsahuje věrohodné distraktory (např. -v vs bez -v, > vs >>). Čtěte pozorně!',
      icon: <MoveRight className="w-8 h-8 text-[var(--warning)]" />,
    },
    {
      title: 'Bezpečný trénink i s rm a dd',
      desc: 'Destruktivní příkazy vyžadují potvrzovací mikro-kvíz. Bezpečnost a kontrola na prvním místě.',
      icon: <ShieldCheck className="w-8 h-8 text-[var(--success)]" />,
    },
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in-up">
      <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl p-6 shadow-[var(--shadow-lg)] flex flex-col gap-5 text-[var(--text-primary)]">
        <div className="flex items-center justify-between">
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? 'w-6 bg-[var(--primary)]' : 'w-2 bg-[var(--border-default)]'
                }`}
              />
            ))}
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
            aria-label="Zavřít průvodce"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col items-center text-center gap-3 py-2">
          <h2 className="text-xl font-extrabold text-[var(--text-primary)] flex items-center justify-center gap-2.5">
            <span className="shrink-0">{steps[step].icon}</span>
            <span>{steps[step].title}</span>
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {steps[step].desc}
          </p>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="btn-ghost flex-1 py-3 px-4 text-xs font-semibold min-h-[48px] cursor-pointer"
          >
            Přeskočit
          </button>

          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="flex-1 py-3 px-4 rounded-lg font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-text-on)] min-h-[48px] cursor-pointer"
            >
              Dále
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 py-3 px-4 rounded-lg font-bold bg-[var(--success)] hover:opacity-90 text-white min-h-[48px] cursor-pointer"
            >
              Začít hrát!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
