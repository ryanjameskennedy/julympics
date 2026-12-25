export function formatTime(seconds: number, tenths = true): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  const sec = tenths ? rest.toFixed(1).padStart(4, '0') : Math.floor(rest).toString().padStart(2, '0');
  return `${m}:${sec}`;
}

export function formatGap(seconds: number): string {
  if (seconds < 0.05) return '';
  return `+${formatTime(seconds)}`;
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function shortTime(seconds: number): string {
  if (seconds >= 120) return formatTime(seconds);
  const total = Math.round(Math.max(0, seconds) * 100);
  const m = Math.floor(total / 6000);
  const sec = Math.floor((total % 6000) / 100);
  const hundredths = (total % 100).toString().padStart(2, '0');
  return m ? `${m}:${sec.toString().padStart(2, '0')}.${hundredths}` : `${sec}.${hundredths}`;
}

export function shortName(name: string): string {
  if (name.startsWith('Mr ')) return name;
  const parts = name.split(' ');
  return parts.length > 1 ? parts.slice(1).join(' ') : name;
}

export function shortDate(when: string | number): string {
  const d = new Date(when);
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${day} ${time}`;
}
