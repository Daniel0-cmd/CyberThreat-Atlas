import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import {
  match,
  counts,
  filterDates,
  classify,
  severity,
  source,
  incident,
  institution,
} from "../model.mjs";
import { extract, collect } from "../ingest.mjs";
const banks = [{ name: "Test Bank", aliases: ["Example Credit"], id: 1 }];
const feed = {
  endpoint: "https://example.org/rss",
  publisher: "Fixture",
  type: "Bulletin",
  reliability: "Test",
};
const xml =
  "<rss><channel><item><title>Test Bank cyber warning</title><link>https://example.org/story</link><pubDate>2020-01-01</pubDate></item></channel></rss>";
test("severity requires evidence", () =>
  assert.deepEqual(
    ["material", "limited", "warning", ""].map(classify),
    severity,
  ));
test("exact institution and alias matching with ambiguity guard", () => {
  assert.equal(match("Example Credit affected", banks), 1);
  assert.equal(match("test banking group", banks), null);
  assert.equal(match("Test bank", banks.concat(banks)), null);
});
test("date bounds and empty analytics", () => {
  const r = filterDates(
    [{ reported: "2020-02-01" }, { reported: "2019-01-01" }],
    "2020-01-01",
    "2020-02-01",
  );
  assert.deepEqual(counts(r, "reported"), [["2020-02-01", 1]]);
  assert.deepEqual(counts([], "country"), []);
});
test("RSS matching, duplicate suggestion, source URL validation", () => {
  const [a] = extract(xml, feed, banks, [
    {
      id: 8,
      bank: 1,
      title: "test bank cyber warning!",
      reported: "2020-01-01",
    },
  ]);
  assert.equal(a.id, 8);
  assert.equal(a.record.severity, "Threat");
  assert.equal(
    extract(
      xml.replace("https://example.org/story", "javascript:void(0)"),
      feed,
      banks,
      [],
    ).length,
    0,
  );
  assert.equal(
    extract(xml.replace("cyber warning", "results"), feed, banks, []).length,
    0,
  );
});
test("blocked feeds and malformed documents fail closed", async () => {
  await assert.rejects(
    collect(feed, [], [], async () => "User-agent: *\nDisallow: /"),
  );
  assert.throws(() => extract("<broken>", feed, banks, []));
  assert.equal(
    (
      await collect(feed, banks, [], async (u) =>
        u.endsWith("txt") ? "User-agent: *\nAllow: /" : xml,
      )
    ).length,
    1,
  );
});
test("API access, audit, duplicate protection, corrections, status and isolated live mode", async (t) => {
  const token = randomBytes(32).toString("hex"),
    dir = mkdtempSync(tmpdir() + "/atlas-");
  for (const mode of ["demo", "live"]) {
    const child = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        PORT: "0",
        HOST: "127.0.0.1",
        MODE: mode,
        DATA_DIR: dir,
        ADMIN_TOKEN: token,
        FEEDS: "[]",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    t.after(() => child.kill());
    const port = (await once(child.stdout, "data"))[0]
      .toString()
      .trim()
      .split(" ")
      .pop();
    const url = "http://127.0.0.1:" + port + "/api/";
    const read = async () => await (await fetch(url + "public")).json();
    const post = (input, path = "admin", auth = token) =>
      fetch(url + path, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + auth,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(input),
      });
    const data = await read();
    assert.equal(data.mode, mode);
    assert.equal(data.queue, undefined);
    assert.equal((await post({}, "admin", "bad")).status, 403);
    if (mode === "live") {
      assert.deepEqual(data.rows, []);
      assert.deepEqual(data.banks, []);
      assert(data.stale);
      continue;
    }
    assert.equal(data.rows.length, 148);
    const r = data.rows[0];
    const input = {
      action: "save",
      bank: r.bank,
      record: incident.parse(r),
      source: source.parse(r.sources[0]),
      note: "Confirmed resolution",
    };
    assert.equal((await post(input)).status, 400);
    input.id = r.id;
    assert.equal((await post({ ...input, bank: 99999 })).status, 400);
    input.record.status = "Resolved";
    assert.equal((await post(input)).status, 200);
    const after = (await read()).rows.find((a) => a.id === r.id);
    assert.equal(after.status, "Resolved");
    assert.equal(after.severity, r.severity);
    assert.equal(
      (await post({ id: r.id, note: "Review date" }, "correct")).status,
      201,
    );
    const info = await (await post({})).json();
    assert.equal(info.corrections.length, 1);
    assert.equal(info.audit.length, 1);
    assert.equal(
      (await post({ action: "retract", id: r.sources[0].id, note: "Test" }))
        .status,
      200,
    );
    assert.equal((await read()).rows[0].verification, "Retracted");
  }
});
