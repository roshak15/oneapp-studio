export type CurriculumClassId = '2Op' | '3Op' | '4Op' | '4Ky';

export const CMDLAB_PACK_IDS = [
  'linux-text-tools',
  'disk-management',
  'processes-services',
  'permissions-ownership',
  'log-forge',
  'firewall-ufw',
  'firewall-firewalld',
  'firewall-windows',
  'firewall-compare',
] as const;

export type CmdLabPackId = (typeof CMDLAB_PACK_IDS)[number];

export const CMDLAB_PACK_LABELS: Record<CmdLabPackId, string> = {
  'linux-text-tools': 'Textové příkazy Linuxu',
  'disk-management': 'Správa disků a FS',
  'processes-services': 'Procesy a služby',
  'permissions-ownership': 'Práva a vlastnictví',
  'log-forge': 'Log Forge — Analýza logů',
  'firewall-ufw': 'Firewall — UFW',
  'firewall-firewalld': 'Firewall — firewalld + zóny',
  'firewall-windows': 'Firewall — Windows',
  'firewall-compare': 'Firewall — Srovnání',
};

export const CURRICULUM_CMDLAB_RECOMMENDATIONS: Record<CurriculumClassId, CmdLabPackId[]> = {
  '2Op': ['firewall-ufw', 'firewall-compare', 'linux-text-tools'],
  '3Op': ['linux-text-tools', 'permissions-ownership', 'processes-services', 'disk-management'],
  '4Op': ['processes-services', 'disk-management', 'log-forge', 'firewall-windows'],
  '4Ky': ['firewall-compare', 'firewall-ufw', 'firewall-firewalld', 'firewall-windows', 'log-forge'],
};

export function getRecommendedCmdLabPacks(cls: CurriculumClassId): CmdLabPackId[] {
  return CURRICULUM_CMDLAB_RECOMMENDATIONS[cls] ?? ['linux-text-tools'];
}

export function getDefaultCmdLabPackForClass(cls?: CurriculumClassId): CmdLabPackId {
  if (!cls) return 'linux-text-tools';
  return getRecommendedCmdLabPacks(cls)[0] ?? 'linux-text-tools';
}

export function resolveCmdLabPackFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('pack')?.trim();
  return raw ? raw : null;
}
