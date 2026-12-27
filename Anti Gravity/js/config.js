// Default categories, payment methods, currencies, and crisp SVG icons

export const CURRENCIES = [
  { code: 'INR', symbol: '₹', label: 'INR (₹) — Indian Rupee', locale: 'en-IN' },
  { code: 'USD', symbol: '$', label: 'USD ($) — US Dollar', locale: 'en-US' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro', locale: 'de-DE' },
  { code: 'GBP', symbol: '£', label: 'GBP (£) — British Pound', locale: 'en-GB' },
  { code: 'AED', symbol: 'AED ', label: 'AED — UAE Dirham', locale: 'en-AE' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥) — Japanese Yen', locale: 'ja-JP' },
  { code: 'CAD', symbol: 'C$', label: 'CAD (C$) — Canadian Dollar', locale: 'en-CA' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$) — Australian Dollar', locale: 'en-AU' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$) — Singapore Dollar', locale: 'en-SG' },
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  { id: 'vehical', name: 'Vehical Related', color: '#3B82F6', icon: 'car' },
  { id: 'commute', name: 'Commute/Transport', color: '#0EA5E9', icon: 'bus' },
  { id: 'health', name: 'Health Related', color: '#EF4444', icon: 'heart' },
  { id: 'entertainment', name: 'Entertainment Related', color: '#F59E0B', icon: 'film' },
  { id: 'food', name: 'Food Drink Related', color: '#F97316', icon: 'utensils' },
  { id: 'haircut', name: 'Haircut Related', color: '#D946EF', icon: 'scissors' },
  { id: 'education', name: 'Education Related', color: '#14B8A6', icon: 'book' },
  { id: 'recharge', name: 'Recharge Related', color: '#8B5CF6', icon: 'bolt' },
  { id: 'cloth', name: 'Cloth/Shoes Related', color: '#EC4899', icon: 'shirt' },
  { id: 'item', name: 'Item Purchase Related', color: '#6366F1', icon: 'bag' },
  { id: 'grocery', name: 'Grocery/Vegi/Fruits Related', color: '#10B981', icon: 'cart' },
  { id: 'saving', name: 'Saving Related', color: '#059669', icon: 'piggy' },
  { id: 'repair', name: 'Home Repair Maintenance', color: '#84CC16', icon: 'wrench' },
  { id: 'other_exp', name: 'Other Expense', color: '#64748B', icon: 'tag' },
];

export const DEFAULT_INCOME_CATEGORIES = [
  { id: 'salary', name: 'Salary', color: '#059669', icon: 'briefcase' },
  { id: 'freelance', name: 'Freelance', color: '#0D9488', icon: 'laptop' },
  { id: 'business', name: 'Business', color: '#2563EB', icon: 'trend' },
  { id: 'investment', name: 'Investments', color: '#7C3AED', icon: 'chart' },
  { id: 'refund', name: 'Refund / Cashback', color: '#0891B2', icon: 'rotate' },
  { id: 'gift', name: 'Gift / Bonus', color: '#DB2777', icon: 'gift' },
  { id: 'other_inc', name: 'Other Income', color: '#64748B', icon: 'wallet' },
];

export const DEFAULT_PAYMENT_METHODS = [
  'UPI',
  'Cash',
  'Credit Card',
  'Debit Card',
  'Bank Transfer',
  'Wallet',
];

export const CATEGORY_COLORS = [
  '#0D9488', '#10B981', '#3B82F6', '#6366F1', '#8B5CF6',
  '#EC4899', '#EF4444', '#F97316', '#F59E0B', '#06B6D4',
  '#84CC16', '#64748B',
];

export const ICONS = {
  utensils: `<path d="M4 3v7a2 2 0 0 0 2 2h1v9M8 3v7M6 3v7M16 3v18M16 3c2.5 0 4 2.5 4 6s-1.5 5-4 5"/>`,
  cart: `<circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M3 4h2l2.4 10.2a2 2 0 0 0 2 1.5h7.6a2 2 0 0 0 2-1.6L21 7H6"/>`,
  car: `<path d="M5 16l1.5-5.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 16"/><path d="M3 16h18v3a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H6v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3z"/><circle cx="7" cy="14" r="0.8" fill="currentColor"/><circle cx="17" cy="14" r="0.8" fill="currentColor"/>`,
  bolt: `<path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"/>`,
  bag: `<path d="M6 8h12l1 12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>`,
  home: `<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6h6v6"/>`,
  heart: `<path d="M12 20s-7-4.4-9-9a5.2 5.2 0 0 1 9-5 5.2 5.2 0 0 1 9 5c-2 4.6-9 9-9 9z"/>`,
  film: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9.5h4M17 9.5h4M3 14.5h4M17 14.5h4"/>`,
  plane: `<path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>`,
  book: `<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>`,
  sparkle: `<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/>`,
  tag: `<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V4h9l8.6 8.6a1.1 1.1 0 0 1 0 .8z"/><circle cx="7.5" cy="8.5" r="1.5"/>`,
  briefcase: `<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>`,
  laptop: `<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/>`,
  trend: `<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>`,
  chart: `<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>`,
  rotate: `<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>`,
  gift: `<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13M12 8S9 3 6.5 5 12 8 12 8zM12 8s3-5 5.5-3S12 8 12 8z"/>`,
  wallet: `<path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M16 12h5v4h-5a2 2 0 0 1 0-4z"/>`,
  bus: `<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 15h.01M16 15h.01M6 18v2M18 18v2"/>`,
  scissors: `<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12"/>`,
  shirt: `<path d="M20.4 6.6L16 3H8L3.6 6.6 5.5 10l2.5-1.2V20h8V8.8L18.5 10z"/>`,
  piggy: `<path d="M19 10a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2a5 5 0 0 0 3 4.6V20h2v-2h6v2h2v-3.4a5 5 0 0 0 2-3.6h2v-3h-2z"/><circle cx="15" cy="9" r="0.8" fill="currentColor"/>`,
  wrench: `<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.5-.5-.5-2.5z"/>`,
  alert: `<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18.2A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0z"/>`,
  calendar: `<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>`,
  // UI icons
  plus: `<path d="M12 5v14M5 12h14"/>`,
  chevronLeft: `<path d="M15 18l-6-6 6-6"/>`,
  chevronRight: `<path d="M9 18l6-6-6-6"/>`,
  search: `<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>`,
  upload: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5M12 3v12"/>`,
  download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>`,
  sheet: `<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>`,
  trash: `<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/>`,
  edit: `<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>`,
  x: `<path d="M18 6L6 18M6 6l12 12"/>`,
  check: `<path d="M20 6L9 17l-5-5"/>`,
  target: `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>`,
  list: `<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>`,
  pie: `<path d="M21.2 15.9A10 10 0 1 1 8 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>`,
  settings: `<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>`,
  arrowUp: `<path d="M12 19V5M5 12l7-7 7 7"/>`,
  arrowDown: `<path d="M12 5v14M19 12l-7 7-7-7"/>`,
  filter: `<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>`,
  moon: `<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`,
  smartphone: `<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 18h.01"/>`,
  info: `<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>`,
};

export function svgIcon(name, size = 20, className = '') {
  const path = ICONS[name] || ICONS.tag;
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export function getMonthKey(dateStr) {
  // dateStr: YYYY-MM-DD
  return String(dateStr || '').slice(0, 7);
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function offsetDateISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey, delta) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatShortMonth(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short' });
}

export function formatDateHeading(dateStr) {
  if (!dateStr) return 'Unknown Date';
  if (dateStr === todayISO()) return 'Today';
  if (dateStr === offsetDateISO(-1)) return 'Yesterday';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
