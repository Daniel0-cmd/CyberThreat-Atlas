import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { timingSafeEqual, createHash } from "node:crypto";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { z } from "zod";
import { institution, source, incident, fingerprint } from "./model.mjs";
import { seed, demoBanks } from "./demo.mjs";
import { collect } from "./ingest.mjs";
const env = process.env,
  mode = z.enum(["demo", "live"]).parse(env.MODE ?? "demo"),
  demo = mode === "demo";
const dir = env.DATA_DIR || "data",
  minutes = z.coerce
    .number()
    .int()
    .min(15)
    .max(10080)
    .parse(env.INTERVAL_MINUTES || 60);
const feeds = demo
  ? []
  : z
      .array(
        z.object({
          endpoint: z.url({ protocol: /^https$/ }),
          publisher: z.string(),
          type: z.string(),
          reliability: z.string(),
        }),
      )
      .parse(JSON.parse(env.FEEDS || "[]"));
process.umask(0o077);
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(dir + "/" + mode + ".sqlite");
db.exec(readFileSync("migrations/001.sql", "utf8"));
const all = (sql, ...args) => db.prepare(sql).all(...args),
  run = (sql, ...args) => db.prepare(sql).run(...args).lastInsertRowid;
function atomic(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    fn();
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
const unpack = ({ body, ...r }) => ({ ...JSON.parse(body), ...r });
function banks() {
  const list = all("SELECT * FROM institutions").map(unpack);
  if (demo)
    for (const b of list) {
      const place = demoBanks.find(
        (p) => p.name === b.name && p.city === b.city,
      );
      if (place) {
        b.lat = place.lat;
        b.lon = place.lon;
      }
    }
  return list;
}
function rows() {
  const registry = new Map(banks().map((b) => [b.id, b]));
  const links = Map.groupBy(
    all(
      "SELECT incident,s.* FROM incident_sources JOIN sources s ON s.id=source",
    ).map(unpack),
    (s) => s.incident,
  );
  const changes = Map.groupBy(
    all("SELECT * FROM updates ORDER BY at,rowid"),
    (u) => u.incident,
  );
  return all(
    "SELECT * FROM incidents WHERE active=1 ORDER BY body->>'reported' DESC,id DESC",
  )
    .map(unpack)
    .map((r) => ({
      ...registry.get(r.bank),
      ...r,
      sources: links.get(r.id) || [],
      updates: changes.get(r.id) || [],
    }));
}
function saveBank(input) {
  const b = institution.parse(input);
  return run(
    "INSERT INTO institutions(parent,body) VALUES(?,?)",
    b.parent,
    JSON.stringify(b),
  );
}
const positive = z.number().int().positive(),
  note = z.string().trim().min(1).max(1200);
function save(input) {
  const bank = positive.parse(input.bank),
    record = incident.parse(input.record),
    src = source.parse(input.source),
    body = JSON.stringify(record);
  if (
    !demo &&
    (!input.verified || new URL(src.url).hostname.endsWith(".invalid"))
  )
    throw Error();
  const current = rows().find((r) => r.id === input.id);
  if (
    (input.id && !current) ||
    rows().some(
      (r) =>
        r.id !== input.id &&
        fingerprint(r) === fingerprint({ ...record, bank }),
    )
  )
    throw Error();
  const id =
    current?.id ??
    run("INSERT INTO incidents(bank,body) VALUES(?,?)", bank, body);
  if (current)
    run(
      "UPDATE incidents SET bank=?,body=?,updated=CURRENT_TIMESTAMP WHERE id=?",
      bank,
      body,
      id,
    );
  if (input.queue) {
    const pending = all(
      "SELECT source FROM queue WHERE id=? AND status='Pending'",
      input.queue,
    )[0];
    if (
      !pending ||
      !all(
        "SELECT id FROM sources WHERE id=? AND url=?",
        pending.source,
        src.url,
      ).length
    )
      throw Error();
    run("UPDATE queue SET status='Approved' WHERE id=?", input.queue);
  }
  run(
    "INSERT INTO sources(url,body) VALUES(?,?) ON CONFLICT(url) DO UPDATE SET body=excluded.body",
    src.url,
    JSON.stringify(src),
  );
  run(
    "INSERT OR IGNORE INTO incident_sources SELECT ?,id FROM sources WHERE url=?",
    id,
    src.url,
  );
  run(
    "INSERT INTO updates VALUES(?,?,CURRENT_TIMESTAMP)",
    id,
    note.parse(input.note) + " · " + record.severity + " / " + record.status,
  );
}
if (demo && !banks().length) atomic(() => seed(saveBank, save));
let busy = false;
async function sync() {
  if (busy) return;
  busy = true;
  try {
    for (const feed of feeds) {
      const key = feed.publisher;
      if (all("SELECT * FROM disabled WHERE feed=?", key).length) continue;
      const last = all(
        "SELECT unixepoch(at) AS t FROM logs WHERE feed=? ORDER BY id DESC LIMIT 1",
        key,
      )[0];
      if (last && Date.now() / 1000 - last.t < minutes * 60) continue;
      try {
        const items = await collect(feed, banks(), rows());
        atomic(() => {
          let created = 0,
            updated = 0;
          for (const item of items) {
            const src = item.source,
              old = all("SELECT * FROM sources WHERE url=?", src.url)[0];
            if (old && old.body === JSON.stringify(src)) continue;
            const sid =
              old?.id ??
              run(
                "INSERT INTO sources(url,body) VALUES(?,?)",
                src.url,
                JSON.stringify(src),
              );
            const body = JSON.stringify(item);
            if (
              all("SELECT id FROM queue WHERE source=? AND body=?", sid, body)
                .length
            )
              continue;
            run(
              "INSERT INTO queue(source,body) VALUES(?,?) ON CONFLICT(source) DO UPDATE SET body=excluded.body,status='Pending'",
              sid,
              body,
            );
            old ? updated++ : created++;
          }
          run(
            "INSERT INTO logs(feed,retrieved,created,updated) VALUES(?,?,?,?)",
            key,
            items.length,
            created,
            updated,
          );
        });
      } catch {
        run(
          "INSERT INTO logs(feed,error) VALUES(?,'Collection failed. Check feed, policy and format.')",
          key,
        );
      }
    }
  } finally {
    busy = false;
  }
}
if (feeds.length) {
  sync();
  setInterval(sync, 60000);
}
function manage(a) {
  switch (a.action) {
    case "bank":
      saveBank(a.bank);
      break;
    case "save":
      save(a);
      break;
    case "reject":
      run(
        "UPDATE queue SET status='Rejected' WHERE id=?",
        positive.parse(a.id),
      );
      break;
    case "close":
      run("UPDATE corrections SET closed=1 WHERE id=?", positive.parse(a.id));
      break;
    case "disable":
      run("INSERT OR IGNORE INTO disabled VALUES(?)", note.parse(a.feed));
      break;
    case "enable":
      run("DELETE FROM disabled WHERE feed=?", note.parse(a.feed));
      break;
    case "merge": {
      const from = positive.parse(a.from),
        to = positive.parse(a.to);
      if (
        all(
          "SELECT DISTINCT bank FROM incidents WHERE id IN (?,?) AND active=1",
          from,
          to,
        ).length !== 1 ||
        rows().filter((r) => [from, to].includes(r.id)).length !== 2
      )
        throw Error();
      run(
        "INSERT OR IGNORE INTO incident_sources SELECT ?,source FROM incident_sources WHERE incident=?",
        to,
        from,
      );
      run("UPDATE updates SET incident=? WHERE incident=?", to, from);
      run("UPDATE incidents SET active=0 WHERE id=?", from);
      run("UPDATE incidents SET updated=CURRENT_TIMESTAMP WHERE id=?", to);
      run(
        "INSERT INTO updates VALUES(?,'Duplicate merged',CURRENT_TIMESTAMP)",
        to,
      );
      break;
    }
    case "retract":
      run("UPDATE sources SET retracted=1 WHERE id=?", positive.parse(a.id));
      run(
        "UPDATE incidents SET body=json_set(body,'$.verification','Retracted','$.status','Disputed'),updated=CURRENT_TIMESTAMP WHERE id IN (SELECT incident FROM incident_sources WHERE source=?)",
        a.id,
      );
      run(
        "INSERT INTO updates SELECT incident,?,CURRENT_TIMESTAMP FROM incident_sources WHERE source=?",
        note.parse(a.note),
        a.id,
      );
      break;
    case "sync":
      break;
    default:
      throw Error();
  }
  run("INSERT INTO audit(action) VALUES(?)", JSON.stringify(a));
}
const hash = (s) => createHash("sha256").update(s).digest(),
  limits = new Map();
setInterval(() => limits.clear(), 60000);
const server = createServer(async (req, res) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "no-store");
  const send = (code, data) => {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  try {
    const path = req.url.split("?")[0];
    if (!path.startsWith("/api/")) {
      const file = path === "/" ? "dist/index.html" : "dist" + path;
      if (
        (path !== "/" && !/^\/assets\/[\w.-]+\.(js|css|woff2)$/.test(path)) ||
        !existsSync(file)
      )
        return send(404, "Missing");
      res.setHeader(
        "Content-Type",
        {
          js: "text/javascript",
          css: "text/css",
          html: "text/html",
          woff2: "font/woff2",
        }[file.split(".").pop()],
      );
      return res.end(readFileSync(file));
    }
    const key =
      req.socket.remoteAddress +
      (["admin", "correct"].includes(path.slice(5)) ? path : "public");
    limits.set(key, (limits.get(key) || 0) + 1);
    if (
      limits.get(key) >
      (path === "/api/correct" ? 5 : path === "/api/admin" ? 40 : 240)
    )
      return send(429, "Slow down");
    if (path === "/api/public" && req.method === "GET") {
      const logs = all("SELECT * FROM logs ORDER BY id DESC LIMIT 500");
      const stale =
        !demo &&
        (!feeds.length ||
          feeds.some((f) => {
            const l = logs.find((l) => l.feed === f.publisher);
            return (
              !l ||
              l.error ||
              Date.now() - Date.parse(l.at.replace(" ", "T") + "Z") >
                minutes * 120000
            );
          }));
      return send(200, {
        mode,
        minutes,
        stale,
        last: logs.find((l) => !l.error)?.at,
        rows: rows(),
        banks: banks(),
      });
    }
    if (
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json"
    )
      return send(400, "JSON required");
    let raw = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      raw += part;
      if (raw.length > 32000) throw Error();
    }
    const a = JSON.parse(raw);
    if (path === "/api/correct") {
      run(
        "INSERT INTO corrections(incident,note) VALUES(?,?)",
        positive.parse(a.id),
        note.parse(a.note),
      );
      return send(201, "Received");
    }
    if (
      path !== "/api/admin" ||
      !(env.ADMIN_TOKEN?.length >= 32) ||
      !timingSafeEqual(
        hash(req.headers.authorization || ""),
        hash("Bearer " + env.ADMIN_TOKEN),
      )
    )
      return send(403, "Access denied");
    if (a.action) {
      atomic(() => manage(a));
      if (a.action === "sync") await sync();
    }
    send(200, {
      queue: all("SELECT * FROM queue WHERE status='Pending'").map((q) => ({
        queue: q.id,
        ...JSON.parse(q.body),
      })),
      corrections: all("SELECT * FROM corrections WHERE closed=0"),
      feeds: feeds.map((f) => f.publisher),
      disabled: all("SELECT feed FROM disabled").map((d) => d.feed),
      logs: all("SELECT * FROM logs ORDER BY id DESC LIMIT 50"),
      audit: all("SELECT * FROM audit ORDER BY id DESC LIMIT 50"),
    });
  } catch {
    send(400, "Invalid fields, duplicate or conflicting change");
  }
}).listen(Number(env.PORT || 3000), env.HOST || "127.0.0.1", () =>
  console.log("CyberThreat Atlas", mode, server.address().port),
);
