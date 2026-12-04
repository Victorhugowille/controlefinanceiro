const TIMEZONE = 'America/Sao_Paulo';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatCurrencyBRL(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return brlFormatter.format(0);
  }
  return brlFormatter.format(numeric);
}

export function formatDateBR(isoDate) {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate));
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: TIMEZONE }).format(date);
}

export function formatDateTimeBR(isoDateTime) {
  if (!isoDateTime) return 'Nunca';
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIMEZONE,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export function getMonthKey(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  return isoDate.slice(0, 7);
}

export function getMonthLabel(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(monthKey || '')) return monthKey || '';
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, 15));
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getTodayISOInSaoPaulo() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}
