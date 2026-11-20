import React, { useState } from 'react';
import {
  Terminal,
  HardDrive,
  Cpu,
  Shield,
  Database,
  ChevronRight,
  ChevronLeft,
  Clock,
  BrickWall,
  Flame,
  Monitor,
  GitCompare,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';

interface PackMeta {
  id: string;
  title: string;
  subtitle: string;
  tasksCount: number;
  minutes: number;
  mode: 'builder' | 'logforge';
  icon: React.ReactNode;
  color: string;
}

const AVAILABLE_PACKS: PackMeta[] = [
  {
    id: 'linux-text-tools',
    title: 'Textové příkazy Linuxu',
    subtitle: 'grep, cut, sort, uniq, awk, sed, tr, wc, roury',
    tasksCount: 20,
    minutes: 10,
    mode: 'builder',
    icon: <Terminal className="w-6 h-6 text-blue-400" />,
    color: 'border-blue-500/40 hover:border-blue-400 bg-blue-950/20',
  },
  {
    id: 'disk-management',
    title: 'Správa disků a FS',
    subtitle: 'lsblk, fdisk, df, du, mount, mkfs, bezpečnostní kvízy',
    tasksCount: 12,
    minutes: 8,
    mode: 'builder',
    icon: <HardDrive className="w-6 h-6 text-amber-400" />,
    color: 'border-amber-500/40 hover:border-amber-400 bg-amber-950/20',
  },
  {
    id: 'processes-services',
    title: 'Procesy a služby',
    subtitle: 'ps aux, top, kill, systemctl status/start, journalctl',
    tasksCount: 12,
    minutes: 8,
    mode: 'builder',
    icon: <Cpu className="w-6 h-6 text-purple-400" />,
    color: 'border-purple-500/40 hover:border-purple-400 bg-purple-950/20',
  },
  {
    id: 'permissions-ownership',
    title: 'Práva a vlastnictví',
    subtitle: 'chmod číselně i symbolicky, chown, umask, ls -l',
    tasksCount: 12,
    minutes: 8,
    mode: 'builder',
    icon: <Shield className="w-6 h-6 text-emerald-400" />,
    color: 'border-emerald-500/40 hover:border-emerald-400 bg-emerald-950/20',
  },
  {
    id: 'log-forge',
    title: 'Log Forge — Analýza logů',
    subtitle: 'Živý náhled pipeline, transformace surových logů, diff výstupu',
    tasksCount: 10,
    minutes: 12,
    mode: 'logforge',
    icon: <Database className="w-6 h-6 text-pink-400" />,
    color: 'border-pink-500/40 hover:border-pink-400 bg-pink-950/20',
  },
];

/** Firewall variants – the student/teacher picks which firewall to practise. */
export const FIREWALL_PACKS: PackMeta[] = [
  {
    id: 'firewall-ufw',
    title: 'UFW (Ubuntu/Debian)',
    subtitle: 'status, default deny, allow/deny portů a sítí, delete, NAT přes before.rules',
    tasksCount: 14,
    minutes: 10,
    mode: 'builder',
    icon: <Flame className="w-6 h-6 text-orange-400" />,
    color: 'border-orange-500/40 hover:border-orange-400 bg-orange-950/20',
  },
  {
    id: 'firewall-firewalld',
    title: 'firewalld (Fedora/RHEL) + zóny',
    subtitle: 'zóny, služby a porty, runtime vs. permanent, masquerade, port forwarding',
    tasksCount: 16,
    minutes: 12,
    mode: 'builder',
    icon: <BrickWall className="w-6 h-6 text-red-400" />,
    color: 'border-red-500/40 hover:border-red-400 bg-red-950/20',
  },
  {
    id: 'firewall-windows',
    title: 'Windows (netsh + PowerShell)',
    subtitle: 'profily Domain/Private/Public, advfirewall, New-NetFirewallRule, portproxy',
    tasksCount: 13,
    minutes: 10,
    mode: 'builder',
    icon: <Monitor className="w-6 h-6 text-sky-400" />,
    color: 'border-sky-500/40 hover:border-sky-400 bg-sky-950/20',
  },
  {
    id: 'firewall-compare',
    title: 'Srovnání všech tří',
    subtitle: 'Přelož pravidlo z UFW do firewalld, netsh a PowerShellu',
    tasksCount: 10,
    minutes: 10,
    mode: 'builder',
    icon: <GitCompare className="w-6 h-6 text-yellow-300" />,
    color: 'border-yellow-500/40 hover:border-yellow-400 bg-yellow-950/20',
  },
];

const PackCard: React.FC<{ pack: PackMeta; onClick: () => void; badge?: string }> = ({ pack, onClick, badge }) => (
  <button
    type="button"
    onClick={onClick}
    className={`p-5 rounded-2xl border-2 text-left transition-all hover:scale-[1.01] active:scale-[0.99] flex flex-col justify-between gap-4 shadow-lg ${pack.color} min-h-[140px]`}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700/60 shrink-0">
          {pack.icon}
        </div>
        <div>
          <h3 className="text-lg font-bold text-white leading-tight">
            {pack.title}
          </h3>
          <span className="text-xs text-slate-400 mt-1 block">
            {pack.subtitle}
          </span>
        </div>
      </div>
      <ChevronRight className="w-5 h-5 text-slate-500 shrink-0 mt-2" />
    </div>

    <div className="flex items-center justify-between text-xs font-mono text-slate-400 pt-3 border-t border-slate-800/80">
      <span className="flex items-center gap-1.5">
        <Clock className="w-3.5 h-3.5" />
        ~{pack.minutes} min
      </span>
      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
        {badge ?? `${pack.tasksCount} úloh`}
      </span>
    </div>
  </button>
);

export const PackSelector: React.FC = () => {
  const { loadPack, setActiveView } = useGameStore();
  const [showFirewallVariants, setShowFirewallVariants] = useState(false);

  const handleSelect = async (packId: string) => {
    await loadPack(packId);
    setActiveView('game');
  };

  if (showFirewallVariants) {
    return (
      <div className="w-full max-w-4xl mx-auto px-4 py-8 flex flex-col gap-6">
        <button
          type="button"
          onClick={() => setShowFirewallVariants(false)}
          className="self-start min-h-[48px] px-4 rounded-xl border border-slate-700 bg-slate-900/70 text-slate-300 hover:text-white hover:border-slate-500 flex items-center gap-2 text-sm font-semibold"
        >
          <ChevronLeft className="w-4 h-4" />
          Zpět na témata
        </button>

        <div className="text-center flex flex-col gap-2">
          <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight font-mono">
            Který firewall?
          </h1>
          <p className="text-slate-400 text-sm md:text-base max-w-xl mx-auto">
            Vyberte nástroj. Bloky skládáte stejně jako jinde – distraktory často pocházejí z „cizí“ syntaxe jiného firewallu.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FIREWALL_PACKS.map((pack) => (
            <PackCard key={pack.id} pack={pack} onClick={() => handleSelect(pack.id)} />
          ))}
        </div>
      </div>
    );
  }

  const firewallTotalTasks = FIREWALL_PACKS.reduce((sum, p) => sum + p.tasksCount, 0);
  const firewallGroup: PackMeta = {
    id: 'firewall',
    title: 'Firewall',
    subtitle: 'UFW, firewalld se zónami, Windows netsh + PowerShell, srovnání',
    tasksCount: firewallTotalTasks,
    minutes: 10,
    mode: 'builder',
    icon: <BrickWall className="w-6 h-6 text-red-400" />,
    color: 'border-red-500/40 hover:border-red-400 bg-red-950/20',
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 flex flex-col gap-6">
      <div className="text-center flex flex-col gap-2">
        <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight font-mono">
          Vyberte téma rozcvičky
        </h1>
        <p className="text-slate-400 text-sm md:text-base max-w-xl mx-auto">
          Krátké 5–10minutové interaktivní úlohy s přetahováním bloků příkazů a rour pro studenty IT.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {AVAILABLE_PACKS.map((pack) => (
          <PackCard key={pack.id} pack={pack} onClick={() => handleSelect(pack.id)} />
        ))}
        <PackCard
          pack={firewallGroup}
          onClick={() => setShowFirewallVariants(true)}
          badge={`${FIREWALL_PACKS.length} varianty · ${firewallTotalTasks} úloh`}
        />
      </div>
    </div>
  );
};
