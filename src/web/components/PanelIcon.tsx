import { useState, type ComponentType } from 'react';
import {
  Activity,
  Bot,
  Box,
  Clock,
  Cloud,
  Code2,
  Container,
  Cpu,
  Database,
  FileCode2,
  Flame,
  Folder,
  Gauge,
  GitBranch,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Network,
  Radio,
  Rocket,
  Server,
  Settings,
  Shield,
  Terminal,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const COLOR_MAP: Record<string, string> = {
  charcoal: '#18181B',
  orange: '#F97316',
  blue: '#2563EB',
  green: '#16A34A',
  violet: '#7C3AED',
  rose: '#E11D48',
  teal: '#0D9488',
  amber: '#D97706',
};

const LUCIDE_MAP: Record<string, ComponentType<{ className?: string }>> = {
  server: Server,
  database: Database,
  db: Database,
  postgres: Database,
  mysql: Database,
  redis: Database,
  terminal: Terminal,
  nvm: Terminal,
  node: Terminal,
  nodejs: Terminal,
  shell: Terminal,
  globe: Globe,
  nginx: Server,
  proxy: Globe,
  web: Globe,
  box: Box,
  docker: Container,
  container: Container,
  cpu: Cpu,
  shield: Shield,
  layers: Layers,
  activity: Activity,
  flame: Flame,
  network: Network,
  'hard-drive': HardDrive,
  storage: HardDrive,
  rocket: Rocket,
  code: Code2,
  folder: Folder,
  key: KeyRound,
  cloud: Cloud,
  zap: Zap,
  bot: Bot,
  ai: Bot,
  clock: Clock,
  cron: Clock,
  mail: Mail,
  'file-code': FileCode2,
  radio: Radio,
  gauge: Gauge,
  settings: Settings,
  wrench: Wrench,
  git: GitBranch,
  'git-branch': GitBranch,
  lock: Lock,
  wifi: Wifi,
};

function guessIconById(panelId?: string): ComponentType<{ className?: string }> {
  const lower = (panelId || '').toLowerCase();
  for (const [key, comp] of Object.entries(LUCIDE_MAP)) {
    if (lower.includes(key)) return comp;
  }
  return Layers;
}

function isEmojiLike(str: string): boolean {
  return /\p{Extended_Pictographic}/u.test(str);
}

interface PanelIconProps {
  panelId?: string;
  iconUrl?: string | null;
  iconName?: string | null;
  iconColor?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_STYLES = {
  sm: { box: 'h-6 w-6 rounded-[7px]', icon: 'h-[13px] w-[13px]', img: 'h-3.5 w-3.5', emoji: 'text-[13px]' },
  md: { box: 'h-7 w-7 rounded-[8px]', icon: 'h-[15px] w-[15px]', img: 'h-4 w-4', emoji: 'text-[14px]' },
  lg: { box: 'h-8 w-8 rounded-[9px]', icon: 'h-[16px] w-[16px]', img: 'h-[18px] w-[18px]', emoji: 'text-[16px]' },
};

export function PanelIcon({
  panelId,
  iconUrl,
  iconName,
  iconColor = 'charcoal',
  size = 'sm',
  className,
}: PanelIconProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const s = SIZE_STYLES[size];

  const isTransparent = iconColor === 'none' || iconColor === 'transparent';
  const bgColor = isTransparent
    ? undefined
    : iconColor.startsWith('#')
      ? iconColor
      : COLOR_MAP[iconColor] || '#18181B';

  if (iconUrl && !imgFailed) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden transition-transform duration-200',
          s.box,
          isTransparent ? 'bg-transparent' : '',
          className
        )}
        style={bgColor ? { backgroundColor: bgColor } : undefined}
      >
        <img
          src={iconUrl}
          alt=""
          onError={() => setImgFailed(true)}
          className={cn(isTransparent ? 'h-full w-full object-contain' : cn(s.img, 'object-contain'))}
        />
      </span>
    );
  }

  if (iconName && isEmojiLike(iconName)) {
    return (
      <span
        className={cn('inline-flex shrink-0 items-center justify-center select-none', s.box, className)}
        style={{ backgroundColor: bgColor || '#F1F1F4' }}
      >
        <span className={s.emoji}>{iconName}</span>
      </span>
    );
  }

  const normalizedKey = (iconName || '').trim().toLowerCase();
  const IconComp = (normalizedKey && LUCIDE_MAP[normalizedKey]) || guessIconById(panelId);

  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center text-white', s.box, className)}
      style={{ backgroundColor: bgColor || '#18181B' }}
    >
      <IconComp className={s.icon} />
    </span>
  );
}
