const DAY = 86_400_000;
export const NEW_WINDOW = DAY;

export function isNew(ts: number) {
  return Date.now() - ts < NEW_WINDOW;
}

export function relativeDate(ts: number) {
  const diff = Date.now() - ts;
  if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.round(diff / 60000))}m`;
  if (diff < DAY) return `${Math.round(diff / 3_600_000)}h`;
  if (diff < 2 * DAY) return "Yesterday";
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)}d`;
  return longDate(ts, new Date(ts).getFullYear() !== new Date().getFullYear());
}

export function longDate(ts: number, withYear = true) {
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

export function compact(n: number) {
  if (n < 1000) return String(n);
  return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, "")}k`;
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

export function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function firstName(name: string) {
  return name.split(/\s+/)[0] ?? name;
}

export function clock(ts: number) {
  return new Date(ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
