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
  iconBg: string;
}

const AVAILABLE_PACKS: PackMeta[] = [
  {
    id: 'linux-text-tools',
    title: 'Textové příkazy Linuxu',
    subtitle: 'grep, cut, sort, uniq, awk, sed, tr, wc, roury',
    tasksCount: 20,
    minutes: 10,
    mode: 'builder',
    icon: <Terminal className="w-6 h-6 text-[var(--primary)]" />,
    iconBg: 'bg-[var(--primary-highlight)] border-[var(--primary)]/25',
  },
  {
    id: 'disk-management',
    title: 'Správa disků a FS',
    subtitle: 'lsblk, fdisk, df, du, mount, mkfs, bezpečnostní kvízy',
    tasksCount: 12,
    minutes: 8,
    mode: 'builder',
    icon: <HardDrive className="w-6 h-6 text-[var(--warning)]" />,
    iconBg: 'bg-[var(--warning-highlight)] border-[var(--warning)]/25',
  },
  {
    id: 'processes-services',
    title: 'Procesy a služby',
    subtitle: 'ps aux, top, kill, systemctl status/start, journalctl',
    tasksCount: 12,
    minutes: 8,
    mode: 'builder',
    icon: <Cpu className="w-6 h-6 text-[var(--primary)]" />,
    iconBg: 'bg-[var(--primary-highlight)] border-[var(--primary)]/25',
  },
  {
    id: 'permissions-ownership',
    title: 'Práva a vlastnictví',
    subtitle: 'chmod číselně i symbolicky, chown, umask, ls -l',
    tasksCount: 12,
    minutes: 8,
    mode: 'builder',
    icon: <Shield className="w-6 h-6 text-[var(--success)]" />,
    iconBg: 'bg-[var(--success-highlight)] border-[var(--success)]/25',
  },
  {
    id: 'log-forge',
    title: 'Log Forge — Analýza logů',
    subtitle: 'Živý náhled pipeline, transformace surových logů, diff výstupu',
    tasksCount: 10,
    minutes: 12,
    mode: 'logforge',
    icon: <Database className="w-6 h-6 text-[var(--primary)]" />,
    iconBg: 'bg-[var(--primary-highlight)] border-[var(--primary)]/25',
  },
];

/** Firewall variants – the student/teacher picks which firewall to practise. */
const FIREWALL_PACKS: PackMeta[] = [
  {
    id: 'firewall-ufw',
    title: 'UFW (Ubuntu/Debian)',
    subtitle: 'status, default deny, allow/deny portů a sítí, delete, NAT přes before.rules',
    tasksCount: 14,
    minutes: 10,
    mode: 'builder',
    icon: <Flame className="w-6 h-6 text-[var(--warning)]" />,
    iconBg: 'bg-[var(--warning-highlight)] border-[var(--warning)]/25',
  },
  {
    id: 'firewall-firewalld',
    title: 'firewalld (Fedora/RHEL) + zóny',
    subtitle: 'zóny, služby a porty, runtime vs. permanent, masquerade, port forwarding',
    tasksCount: 16,
    minutes: 12,
    mode: 'builder',
    icon: <BrickWall className="w-6 h-6 text-[var(--error)]" />,
    iconBg: 'bg-[var(--error-highlight)] border-[var(--error)]/25',
  },
  {
    id: 'firewall-windows',
    title: 'Windows (netsh + PowerShell)',
    subtitle: 'profily Domain/Private/Public, advfirewall, New-NetFirewallRule, portproxy',
    tasksCount: 13,
    minutes: 10,
    mode: 'builder',
    icon: <Monitor className="w-6 h-6 text-[var(--primary)]" />,
    iconBg: 'bg-[var(--primary-highlight)] border-[var(--primary)]/25',
  },
  {
    id: 'firewall-compare',
    title: 'Srovnání všech tří',
    subtitle: 'Přelož pravidlo z UFW do firewalld, netsh a PowerShellu',
    tasksCount: 10,
    minutes: 10,
    mode: 'builder',
    icon: <GitCompare className="w-6 h-6 text-[var(--success)]" />,
    iconBg: 'bg-[var(--success-highlight)] border-[var(--success)]/25',
  },
];

const PackCard: React.FC<{ pack: PackMeta; onClick: () => void; badge?: string }> = ({ pack, onClick, badge }) => (
  <button
    type="button"
    onClick={onClick}
    className="p-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--primary)] text-left transition-[border-color,box-shadow] duration-150 ease-out flex flex-col justify-between gap-4 shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] min-h-[140px] cursor-pointer"
  >
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className={`p-3 rounded-lg border shrink-0 ${pack.iconBg}`}>
          {pack.icon}
        </div>
        <div>
          <h3 className="text-lg font-bold text-[var(--text-primary)] leading-tight">
            {pack.title}
          </h3>
          <span className="text-xs text-[var(--text-secondary)] mt-1 block">
            {pack.subtitle}
          </span>
        </div>
      </div>
      <ChevronRight className="w-5 h-5 text-[var(--text-muted)] shrink-0 mt-2" />
    </div>

    <div className="flex items-center justify-between text-xs font-mono text-[var(--text-muted)] pt-3 border-t border-[var(--border-subtle)] tabular-nums">
      <span className="flex items-center gap-1.5">
        <Clock className="w-3.5 h-3.5" />
        ~{pack.minutes} min
      </span>
      <span className="px-2 py-0.5 rounded bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)] font-semibold">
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
          className="btn-secondary self-start min-h-[48px] px-4 flex items-center gap-2 text-sm font-semibold cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Zpět na témata
        </button>

        <div className="text-center flex flex-col gap-2">
          <h1 className="text-3xl md:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight font-mono">
            Který firewall?
          </h1>
          <p className="text-[var(--text-secondary)] text-sm md:text-base max-w-xl mx-auto">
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
    icon: <BrickWall className="w-6 h-6 text-[var(--error)]" />,
    iconBg: 'bg-[var(--error-highlight)] border-[var(--error)]/25',
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 flex flex-col gap-6">
      <div className="text-center flex flex-col gap-2">
        <h1 className="text-3xl md:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight font-mono">
          Vyberte téma rozcvičky
        </h1>
        <p className="text-[var(--text-secondary)] text-sm md:text-base max-w-xl mx-auto">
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
