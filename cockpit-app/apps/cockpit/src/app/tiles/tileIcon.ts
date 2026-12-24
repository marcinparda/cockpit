import {
  Activity,
  BookOpen,
  Brain,
  CheckSquare,
  Database,
  Dices,
  DollarSign,
  LayoutGrid,
  Target,
  User,
} from 'lucide-react';

const TILE_ICONS = {
  activity: Activity,
  'book-open': BookOpen,
  brain: Brain,
  'check-square': CheckSquare,
  database: Database,
  'dollar-sign': DollarSign,
  dices: Dices,
  target: Target,
  user: User,
} as const;

/** The lucide icon for a Tile's `icon` name; unknown names fall back to a generic icon. */
export function tileIcon(name: string) {
  return TILE_ICONS[name as keyof typeof TILE_ICONS] ?? LayoutGrid;
}
