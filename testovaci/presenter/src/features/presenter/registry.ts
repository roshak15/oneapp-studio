import {
  Code2,
  FileText,
  Image as ImageIcon,
  MonitorPlay,
  Network,
  Terminal,
  type LucideIcon,
} from 'lucide-react';
import type { SlideContent, SlideType } from '../../core/types/presentation';

interface SlideDefinition {
  type: SlideType;
  label: string;
  icon: LucideIcon;
  iconClassName: string;
  showInTypePicker: boolean;
  quickAdd?: { label: string; fullWidth?: boolean };
  createContent: () => SlideContent;
}

const withBullets = (content: SlideContent = {}): SlideContent => ({
  bullet_points: ['Klíčové poznatky pro studenty SPŠE.'],
  ...content,
});

/**
 * Metadata a výchozí obsah pro všechny typy snímků. Odrážky patří ke každému
 * typu; továrny vracejí vlastní pole i objekty, aby se snímky neovlivňovaly.
 */
export const slideRegistry: Record<SlideType, SlideDefinition> = {
  theory: {
    type: 'theory',
    label: 'Teorie (odrážky)',
    icon: FileText,
    iconClassName: 'text-blue-400',
    showInTypePicker: true,
    createContent: () => withBullets(),
  },
  code_walkthrough: {
    type: 'code_walkthrough',
    label: 'C/C++ kód',
    icon: Code2,
    iconClassName: 'text-cyan-400',
    showInTypePicker: true,
    quickAdd: { label: 'Kód' },
    createContent: () => withBullets({
      code: { language: 'cpp', snippet: '#include <stdio.h>\n...' },
    }),
  },
  terminal_output: {
    type: 'terminal_output',
    label: 'Bash terminál',
    icon: Terminal,
    iconClassName: 'text-emerald-400',
    showInTypePicker: true,
    quickAdd: { label: 'Terminál' },
    createContent: () => withBullets({
      terminal: { command: 'ps -ef', output: 'root 1 0 ...' },
    }),
  },
  network_topology: {
    type: 'network_topology',
    label: 'Mermaid topologie',
    icon: Network,
    iconClassName: 'text-amber-400',
    showInTypePicker: true,
    quickAdd: { label: 'Mermaid topologie', fullWidth: true },
    createContent: () => withBullets({
      mermaid_diagram: 'graph LR\n  PC1[Klient] --> SW[Switch]',
    }),
  },
  table: {
    type: 'table',
    label: 'Tabulka',
    icon: FileText,
    iconClassName: 'text-blue-400',
    // Tabulka je podporovaná v importu/náhledu, původní picker ji nenabízel.
    showInTypePicker: false,
    createContent: () => withBullets(),
  },
  embed: {
    type: 'embed',
    label: 'Simulace (iframe)',
    icon: MonitorPlay,
    iconClassName: 'text-fuchsia-400',
    showInTypePicker: true,
    quickAdd: { label: 'Embed (iframe)' },
    createContent: () => withBullets({
      embed: { url: 'https://', title: 'Interaktivní simulace' },
    }),
  },
  image: {
    type: 'image',
    label: 'Obrázek / Galerie (URL)',
    icon: ImageIcon,
    iconClassName: 'text-pink-400',
    showInTypePicker: true,
    quickAdd: { label: 'Obrázek' },
    createContent: () => withBullets({
      images: [{ url: '', caption: 'Popisek obrázku' }],
    }),
  },
  blocks: {
    type: 'blocks',
    label: 'Vizuální bloky',
    icon: FileText,
    iconClassName: 'text-indigo-400',
    showInTypePicker: true,
    quickAdd: { label: 'Vizuální bloky' },
    createContent: () => withBullets({
      blocks: [{ title: 'Blok 1', text: 'Obsah' }, { title: 'Blok 2', text: 'Obsah' }],
    }),
  },
};

export const slideTypeOptions = Object.values(slideRegistry)
  .filter((definition) => definition.showInTypePicker);

export const quickAddSlideTypes = Object.values(slideRegistry)
  .filter((definition) => definition.quickAdd);

export function isSlideType(value: string): value is SlideType {
  return Object.prototype.hasOwnProperty.call(slideRegistry, value);
}

/** Neznámý typ má stejně jako dříve obecnou ikonu teorie. */
export function getSlideDefinition(type: string): SlideDefinition {
  return isSlideType(type) ? slideRegistry[type] : slideRegistry.theory;
}

export function createDefaultSlideContent(type: SlideType): SlideContent {
  return getSlideDefinition(type).createContent();
}
