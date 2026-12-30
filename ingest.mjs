import { XMLParser, XMLValidator } from "fast-xml-parser";
import robotsParser from "robots-parser";
import { setTimeout as delay } from "node:timers/promises";
import { source, url, match, classify, fingerprint } from "./model.mjs";
const cache = new Map();
async function read(endpoint) {
  url.parse(endpoint);
  const saved = cache.get(endpoint);
  if (saved && Date.now() - saved.time < 900000) return saved.text;
  for (let n = 0; n < 3; n++) {
    const res = await fetch(endpoint, {
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: { "User-Agent": "CyberThreatAtlas/1.0" },
    }).catch(() => null);
    if (!res || res.status >= 500) {
      await delay(1000 * 2 ** n);
      continue;
    }
    if (!res.ok) throw Error("HTTP " + res.status);
    let bytes = 0,
      chunks = [];
    for await (const chunk of res.body) {
      if ((bytes += chunk.length) > 2000000) throw Error("Too large");
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString();
    cache.set(endpoint, { text, time: Date.now() });
    return text;
  }
  throw Error("Unavailable");
}
export function extract(xml, feed, banks, rows) {
  if (/<!DOCTYPE/i.test(xml) || XMLValidator.validate(xml) !== true)
    throw Error("Invalid XML");
  const channel = new XMLParser({
    processEntities: false,
    parseTagValue: false,
  }).parse(xml).rss?.channel;
  if (!channel) throw Error("Expected RSS");
  return [channel.item ?? []]
    .flat()
    .slice(0, 200)
    .flatMap((item) => {
      const title = item?.title;
      if (
        typeof title !== "string" ||
        !/cyber|ransomware|breach|phishing|malware|ddos|data theft|unauthorized access/i.test(
          title,
        )
      )
        return [];
      const bank = match(title, banks);
      if (!bank && !/bank/i.test(title)) return [];
      const d = new Date(item.pubDate);
      if (!Number.isFinite(+d) || d > new Date()) return [];
      const result = source.safeParse({
        ...feed,
        url: item.link,
        title,
        published: d.toISOString().slice(0, 10),
      });
      if (!result.success) return [];
      const record = {
        title,
        reported: result.data.published,
        severity: classify(/warning|advisory/i.test(title) ? "warning" : ""),
        verification: "Single-source report",
        status: "Reported",
        category: "Unknown",
        occurred: null,
        rationale: "Headline only. Verify evidence before approval.",
        summary: "",
        financial: "Unknown",
        customers: "Unknown",
        operations: "Unknown",
      };
      const duplicate = rows.find(
        (r) => fingerprint(r) === fingerprint({ ...record, bank }),
      );
      return [
        { bank, record, source: result.data, id: duplicate?.id, note: "" },
      ];
    });
}
export async function collect(feed, banks, rows, reader = read) {
  const robots = new URL("/robots.txt", url.parse(feed.endpoint)).href;
  const policy = robotsParser(robots, await reader(robots));
  if (
    policy.isAllowed(feed.endpoint, "CyberThreatAtlas") !== true ||
    policy.getCrawlDelay("CyberThreatAtlas")
  )
    throw Error("Policy restricted");
  return extract(await reader(feed.endpoint), feed, banks, rows);
}
