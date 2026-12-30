import { z } from "zod";
export const severity = [
  "Major attack",
  "Minor attack",
  "Threat",
  "Unclassified",
];
export const statuses = [
  "Reported",
  "Under investigation",
  "Confirmed",
  "Ongoing",
  "Contained",
  "Resolved",
  "Disputed",
  "Unknown",
];
export const verification = [
  "Officially confirmed",
  "Independently corroborated",
  "Single-source report",
  "Unverified claim",
  "Retracted",
];
export const classify = (evidence) =>
  severity[["material", "limited", "warning"].indexOf(evidence)] ?? severity[3];
export function match(title, banks) {
  const hits = banks.filter((b) =>
    [b.name, ...b.aliases].some((n) =>
      (" " + clean(title) + " ").includes(" " + clean(n) + " "),
    ),
  );
  return hits.length === 1 ? hits[0].id : null;
}
export const clean = (s) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export const fingerprint = (r) =>
  [r.bank, clean(r.title), r.reported].join("|");
export const filterDates = (rows, start, end) =>
  rows.filter(
    (r) => (!start || r.reported >= start) && (!end || r.reported <= end),
  );
export const counts = (rows, key) =>
  Object.entries(
    rows.reduce((a, r) => {
      a[r[key]] = (a[r[key]] || 0) + 1;
      return a;
    }, Object.create(null)),
  ).sort((a, b) => b[1] - a[1]);
const str = z.string().trim().min(1).max(1500),
  date = z.iso.date(),
  id = z.number().int().positive();
export const url = z
  .url({ protocol: /^https$/ })
  .max(2000)
  .refine((s) => !new URL(s).username && !new URL(s).password);
export const institution = z.object({
  name: str,
  aliases: z.array(str),
  parent: id.nullable(),
  type: str,
  country: str,
  region: str,
  city: str,
  website: url.nullable(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export const source = z.object({
  publisher: str,
  type: str,
  url,
  title: str,
  published: date,
  reliability: str,
});
export const incident = z
  .object({
    title: str,
    summary: str,
    severity: z.enum(severity),
    rationale: str,
    status: z.enum(statuses),
    verification: z.enum(verification),
    category: str,
    occurred: date.nullable(),
    reported: date,
    operations: str,
    financial: str,
    customers: str,
  })
  .refine(
    (r) =>
      r.reported <= new Date().toISOString().slice(0, 10) &&
      (!r.occurred || r.occurred <= r.reported) &&
      (!severity.slice(0, 2).includes(r.severity) ||
        verification.slice(0, 2).includes(r.verification)) &&
      (r.status !== "Ongoing" ||
        verification.slice(0, 2).includes(r.verification)),
  );
