'use client';
/** How a request form looks: its icon (one of a fixed set) and colour. */
import {
  Airplane,
  Award,
  Book1,
  Briefcase,
  Calendar,
  Car,
  ClipboardTick,
  Clock,
  Coffee,
  DocumentText,
  DollarCircle,
  Gift,
  Health,
  Home2,
  Monitor,
  Receipt2,
  Weight
} from 'iconsax-react';

export const FORM_ICONS: Record<string, typeof DocumentText> = {
  document: DocumentText,
  clock: Clock,
  money: DollarCircle,
  receipt: Receipt2,
  trip: Airplane,
  car: Car,
  sport: Weight,
  health: Health,
  training: Book1,
  equipment: Monitor,
  gift: Gift,
  calendar: Calendar,
  home: Home2,
  work: Briefcase,
  award: Award,
  meal: Coffee,
  check: ClipboardTick
};

export const FORM_COLORS = [
  '#4F46E5',
  '#2563EB',
  '#0891B2',
  '#059669',
  '#65A30D',
  '#D97706',
  '#EA580C',
  '#DC2626',
  '#DB2777',
  '#7C3AED',
  '#475569'
];

/** Names of FORM_COLORS, same order (forms.color.<name>), so a colour is announced by name, not hex. */
export const FORM_COLOR_NAMES = [
  'indigo',
  'blue',
  'cyan',
  'green',
  'lime',
  'amber',
  'orange',
  'red',
  'pink',
  'violet',
  'gray'
] as const;

/** The form's icon on a soft tile of its colour. */
export function FormIcon({
  icon,
  color,
  size = 40
}: {
  icon?: string | null;
  color?: string | null;
  size?: number;
}) {
  const Icon = (icon && FORM_ICONS[icon]) || DocumentText;
  const c = color || '#4F46E5';
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-lg"
      style={{ width: size, height: size, background: `${c}1A`, color: c }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.5)} color={c} variant="Bulk" />
    </span>
  );
}
