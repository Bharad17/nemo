import { Platform } from 'react-native';

export const c = {
  cream: '#FFFCF8',
  card: '#FFFFFF',
  ink: '#14312B',
  muted: '#6B8580',
  teal: '#2EE6C5',
  tealDeep: '#0FA58C',
  mint: '#E4FAF5',
  cheek: '#FFB4B0',
  sun: '#FFD54A',
  coral: '#FF7A6B',
  coralSoft: '#FFF0EE',
  green: '#1DB87A',
  greenSoft: '#E8FBF3',
  amber: '#E59A00',
  amberSoft: '#FFF8E5',
  line: '#EFE8DD',
};

export const r = { sm: 12, md: 20, lg: 28, pill: 999 };
export const s = (n: number) => n * 4;
export const CURRENCY_SYMBOL = '₹';

export const t = {
  display: { fontSize: 40, fontWeight: '800' as const, letterSpacing: -1, color: c.ink },
  title: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.4, color: c.ink },
  heading: { fontSize: 18, fontWeight: '700' as const, letterSpacing: -0.2, color: c.ink },
  body: { fontSize: 16, lineHeight: 23, color: c.muted },
  caption: { fontSize: 13, lineHeight: 18, color: c.muted },
  num: { fontVariant: ['tabular-nums' as const], fontWeight: '800' as const, color: c.ink },
};

export const shadow = Platform.select({
  ios: {
    shadowColor: '#14312B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
  },
  android: {
    elevation: 2,
  },
  default: {},
});

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8787'; // Android emulator -> PC; replace with Render URL for APK

export const CATEGORIES = [
  'Housing',
  'Groceries',
  'Transport',
  'Utilities',
  'Shopping',
  'Entertainment',
  'Subscriptions',
  'Healthcare',
  'Debt',
  'Income',
  'Other',
] as const;

export const EXPENSE_CATEGORIES = CATEGORIES.filter((cat) => cat !== 'Income');

export const CATEGORY_COLORS: Record<string, string> = {
  Housing: '#0FA58C',
  Groceries: '#1DB87A',
  Transport: '#2EB8E6',
  Utilities: '#7C8CF8',
  Shopping: '#FF8A65',
  Entertainment: '#B47AEA',
  Subscriptions: '#F5B041',
  Healthcare: '#EC7063',
  Debt: '#FF7A6B',
  Income: '#1DB87A',
  Other: '#6B8580',
};

export const FREQUENCIES = [
  { id: 'weekly', label: 'Weekly' },
  { id: 'biweekly', label: 'Bi-weekly' },
  { id: 'twice_monthly', label: 'Twice a month' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
] as const;

export const FREQUENCY_MULTIPLIERS: Record<string, number> = {
  weekly: 52 / 12,
  biweekly: 26 / 12,
  twice_monthly: 2,
  monthly: 1,
  yearly: 1 / 12,
};

export function toMonthly(amount: number, frequency: string): number {
  const mult = FREQUENCY_MULTIPLIERS[frequency] ?? 1;
  return (Number(amount) || 0) * mult;
}

export function formatMoney(amount: number, opts?: { decimals?: number; signed?: boolean }): string {
  const val = Number.isFinite(amount) ? amount : 0;
  const decimals = opts?.decimals ?? (Math.abs(val % 1) > 0.005 ? 2 : 0);
  const absFormatted = Math.abs(val).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (val < 0) return `-${CURRENCY_SYMBOL}${absFormatted}`;
  if (opts?.signed && val > 0) return `+${CURRENCY_SYMBOL}${absFormatted}`;
  return `${CURRENCY_SYMBOL}${absFormatted}`;
}

export function getMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getPreviousMonthKey(date = new Date()): string {
  const prev = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return getMonthKey(prev);
}

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
