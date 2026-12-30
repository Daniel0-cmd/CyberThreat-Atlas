import { useState } from "react";
import {
  incident,
  source,
  severity,
  statuses,
  verification,
} from "../model.mjs";
const blank = {
  bank: null,
  record: {
    title: "",
    summary: "",
    severity: "Unclassified",
    rationale: "",
    status: "Reported",
    verification: "Single-source report",
    category: "Unknown",
    occurred: null,
    reported: "",
    operations: "Unknown",
    customers: "Unknown",
    financial: "Unknown",
  },
  source: {
    url: "",
    title: "",
    publisher: "",
    published: "",
    type: "",
    reliability: "",
  },
  note: "",
};
export default function Admin({ data, refresh }) {
  const [token, key] = useState(""),
    [info, set] = useState<any>(),
    [message, msg] = useState(""),
    [draft, edit] = useState<any>(null);
  async function send(body = {}) {
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        msg(await r.json());
        if (r.status === 403) set(null);
        return;
      }
      set(await r.json());
      msg("Ready");
      edit(null);
      refresh();
    } catch {
      msg("Request failed");
    }
  }
  return (
    <article className="admin">
      <h1>Editorial desk</h1>
      {!info ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            type="password"
            placeholder="Administrator token"
            value={token}
            onChange={(e) => key(e.target.value)}
          />
          <button>Sign in</button>
        </form>
      ) : (
        <>
          <button
            onClick={() => {
              key("");
              set(null);
              edit(null);
              msg("");
            }}
          >
            Sign out
          </button>
          <button onClick={() => send({ action: "sync" })}>
            Sync eligible feeds
          </button>
          <h3>Feeds</h3>
          {info.feeds.map((feed) => {
            const action = info.disabled.includes(feed) ? "enable" : "disable";
            return (
              <button key={feed} onClick={() => send({ action, feed })}>
                {action} {feed}
              </button>
            );
          })}
          <h3>Corrections</h3>
          {info.corrections.map((c) => (
            <p key={c.id}>
              #{c.incident} {c.note}{" "}
              <button onClick={() => send({ action: "close", id: c.id })}>
                Close
              </button>
            </p>
          ))}
          <h3>Review queue ({info.queue.length})</h3>
          {info.queue.map((q) => (
            <p key={q.queue}>
              {q.source.publisher} · {q.record.title}{" "}
              {q.id && "Possible duplicate #" + q.id}
              <button onClick={() => edit({ ...q, id: undefined })}>
                Review
              </button>
              <button onClick={() => send({ action: "reject", id: q.queue })}>
                Reject
              </button>
            </p>
          ))}
          <button onClick={() => edit(blank)}>New report</button>
          <button
            onClick={() =>
              edit({
                institution: {
                  name: "",
                  aliases: [],
                  parent: null,
                  type: "",
                  country: "",
                  city: "",
                  region: "",
                  website: null,
                  lat: 0,
                  lon: 0,
                },
              })
            }
          >
            Add institution
          </button>
          <select
            aria-label="Edit published report"
            value=""
            onChange={(e) => {
              const r = data.rows.find((r) => r.id === +e.target.value);
              if (r)
                edit({
                  id: r.id,
                  bank: r.bank,
                  record: incident.parse(r),
                  source: source.parse(r.sources[0]),
                  note: "",
                });
            }}
          >
            <option value="">Edit published report</option>
            {data.rows.map((r) => (
              <option key={r.id} value={r.id}>
                #{r.id} {r.name} · {r.reported}
              </option>
            ))}
          </select>
          {draft && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(
                  draft.institution
                    ? { action: "bank", bank: draft.institution }
                    : { action: "save", ...draft },
                );
              }}
            >
              {!draft.institution && (
                <>
                  <label>
                    Institution
                    <select
                      required
                      value={draft.bank || ""}
                      onChange={(e) =>
                        edit({ ...draft, bank: +e.target.value })
                      }
                    >
                      <option value="">Select</option>
                      {data.banks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Update existing ID (blank for new)
                    <input
                      type="number"
                      value={draft.id || ""}
                      onChange={(e) =>
                        edit({ ...draft, id: +e.target.value || undefined })
                      }
                    />
                  </label>
                </>
              )}
              {(draft.institution ? ["institution"] : ["record", "source"]).map(
                (section) => (
                  <fieldset key={section}>
                    <legend>{section}</legend>
                    {Object.entries(draft[section]).map(([k, v]: any) => {
                      const options = {
                        severity,
                        status: statuses,
                        verification,
                      }[k];
                      const update = (s) =>
                        edit({
                          ...draft,
                          [section]: {
                            ...draft[section],
                            [k]: ["lat", "lon", "parent"].includes(k)
                              ? s === ""
                                ? null
                                : +s
                              : k === "aliases"
                                ? s.split(",").filter(Boolean)
                                : s || null,
                          },
                        });
                      return (
                        <label key={k}>
                          {k}
                          {options ? (
                            <select
                              value={v}
                              onChange={(e) => update(e.target.value)}
                            >
                              {options.map((o) => (
                                <option key={o}>{o}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={
                                ["reported", "occurred", "published"].includes(
                                  k,
                                )
                                  ? "date"
                                  : "text"
                              }
                              value={v ?? ""}
                              onChange={(e) => update(e.target.value)}
                            />
                          )}
                        </label>
                      );
                    })}
                  </fieldset>
                ),
              )}
              {!draft.institution && (
                <>
                  <input
                    required
                    placeholder="Public update note"
                    value={draft.note}
                    onChange={(e) => edit({ ...draft, note: e.target.value })}
                  />
                  <label>
                    <input
                      type="checkbox"
                      required
                      onChange={(e) =>
                        edit({ ...draft, verified: e.target.checked })
                      }
                    />{" "}
                    I checked the original source, institution and
                    classification
                  </label>
                </>
              )}
              <button>Approve and save</button>
              <button type="button" onClick={() => edit(null)}>
                Cancel
              </button>
            </form>
          )}
          <details>
            <summary>Merge duplicates or retract sources</summary>
            {data.rows.map((r) => (
              <div key={r.id}>
                #{r.id} {r.name} · {r.reported}
                <button
                  onClick={() => {
                    const to = Number(prompt("Merge into report ID"));
                    if (to) send({ action: "merge", from: r.id, to });
                  }}
                >
                  Merge
                </button>
                {r.sources.map((s) => (
                  <button
                    key={s.id}
                    disabled={!!s.retracted}
                    onClick={() => {
                      const note = prompt(
                        "Reason for retracting this source across all reports",
                      );
                      if (note) send({ action: "retract", id: s.id, note });
                    }}
                  >
                    Retract {s.publisher} #{s.id}
                  </button>
                ))}
              </div>
            ))}
          </details>
          {["logs", "audit"].map((k) => (
            <details key={k}>
              <summary>{k}</summary>
              <pre>{JSON.stringify(info[k], null, 2)}</pre>
            </details>
          ))}
        </>
      )}
      <p role="status">{message}</p>
    </article>
  );
}
