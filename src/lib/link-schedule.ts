export interface LinkSchedule {
  starts_at?: string | null;
  ends_at?: string | null;
}

export type ScheduleStatus = "always" | "live" | "upcoming" | "ended" | "invalid";

export function getScheduleStatus(link: LinkSchedule, now = Date.now()): ScheduleStatus {
  const start = link.starts_at ? new Date(link.starts_at).getTime() : null;
  const end = link.ends_at ? new Date(link.ends_at).getTime() : null;
  if (start === null && end === null) return "always";
  if (start !== null && end !== null && end <= start) return "invalid";
  if (start !== null && now < start) return "upcoming";
  if (end !== null && now >= end) return "ended";
  return "live";
}

export function isLinkLive(link: LinkSchedule, now = Date.now()): boolean {
  const status = getScheduleStatus(link, now);
  return status === "always" || status === "live";
}

/** ISO time -> value for <input type="datetime-local">, in the visitor's own time zone. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Value of <input type="datetime-local"> -> ISO time, or null when it is empty. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
