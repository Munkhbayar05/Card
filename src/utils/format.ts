/** 1250000 -> "1,250,000₮" */
export function formatMoney(amount: number, opts: { sign?: boolean } = {}): string {
  const rounded = Math.round(amount);
  const body = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  let sign = '';
  if (rounded < 0) sign = '−';
  else if (opts.sign && rounded > 0) sign = '+';
  return `${sign}${body}₮`;
}

const MONTHS = ['1-р', '2-р', '3-р', '4-р', '5-р', '6-р', '7-р', '8-р', '9-р', '10-р', '11-р', '12-р'];

/** ISO -> "12-р сарын 21, 14:05" */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${MONTHS[d.getMonth()]} сарын ${d.getDate()}, ${hh}:${mm}`;
}

/** Group header label: "Өнөөдөр", "Өчигдөр" or "12-р сарын 19" */
export function formatDayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (diffDays === 0) return 'Өнөөдөр';
  if (diffDays === 1) return 'Өчигдөр';
  return `${MONTHS[d.getMonth()]} сарын ${d.getDate()}`;
}
