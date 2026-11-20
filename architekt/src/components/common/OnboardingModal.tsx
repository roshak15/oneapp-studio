import React, { useState, useEffect } from 'react';
import { MoveRight, MousePointerClick, ShieldCheck, X } from 'lucide-react';

export const OnboardingModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const seen = localStorage.getItem('cmdlab_onboarding_seen');
    if (!seen) {
      setIsOpen(true);
    }
  }, []);

  const handleClose = () => {
    localStorage.setItem('cmdlab_onboarding_seen', 'true');
    setIsOpen(false);
  };

  const steps = [
    {
      title: 'Přetahujte nebo klikejte bloky',
      desc: 'Přetažením prstem nebo kliknutím vložte bloky z palety do příkazového řádku v terminálu.',
      icon: <MousePointerClick className="w-8 h-8 text-blue-400" />,
    },
    {
      title: 'Pozor na falešné přepínače',
      desc: 'Každá úloha obsahuje věrohodné distraktory (např. -v vs bez -v, > vs >>). Čtěte pozorně!',
      icon: <MoveRight className="w-8 h-8 text-orange-400" />,
    },
    {
      title: 'Bezpečný trénink i s rm a dd',
      desc: 'Destruktivní příkazy vyžadují potvrzovací mikro-kvíz. Bezpečnost a kontrola na prvním místě.',
      icon: <ShieldCheck className="w-8 h-8 text-emerald-400" />,
    },
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl p-6 shadow-2xl flex flex-col gap-5 text-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === step ? 'w-6 bg-emerald-400' : 'w-2 bg-slate-700'
                }`}
              />
            ))}
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white"
            aria-label="Přeskočit"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col items-center text-center gap-3 py-2">
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
            {steps[step].icon}
          </div>
          <h3 className="text-xl font-extrabold text-white">
            {steps[step].title}
          </h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            {steps[step].desc}
          </p>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 py-3 px-4 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 min-h-[48px]"
          >
            Přeskočit
          </button>

          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="flex-1 py-3 px-4 rounded-xl font-bold bg-blue-600 hover:bg-blue-500 text-white min-h-[48px]"
            >
              Dále
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 py-3 px-4 rounded-xl font-bold bg-emerald-600 hover:bg-emerald-500 text-white min-h-[48px]"
            >
              Začít hrát!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
