export const parseYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const fmtDate = (s: string | null | undefined) =>
  s ? parseYmd(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
export const fmtMoney = (n: number | null | undefined) => (n || n === 0 ? Number(n).toLocaleString() : '');
export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
