import React, {
  useEffect,
  useState as state,
  lazy,
  Suspense,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Shield,
  Globe2,
  Search,
  Activity,
  TriangleAlert,
  ShieldAlert,
  Radio,
  TowerControl,
  SlidersHorizontal,
  PanelRight,
  Play,
  Pause,
  RotateCcw,
  X,
  Landmark,
  ChartColumn,
  BookOpen,
  Database,
  Clock3,
  BadgeCheck,
  ChevronRight,
  Download,
  Info,
  LockKeyhole,
} from "lucide-react";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "./style.css";
import { severity, filterDates, counts } from "../model.mjs";
import Admin from "./Admin";
const Earth = lazy(() => import("./Earth"));
const colors = ["#ff575e", "#ffa51f", "#fadc37", "#9eabc0"];
const color = (s) => colors[severity.indexOf(s)];
const pages = [
  "Overview",
  "Explorer",
  "Institutions",
  "Analytics",
  "Methodology",
  "About",
  "Admin",
];
const icons = [
  Globe2,
  Database,
  Landmark,
  ChartColumn,
  BookOpen,
  Info,
  LockKeyhole,
];
const unique = (a) => [...new Set<string>(a)].sort();
const date = (d) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const search = (r, q) =>
  [r.name, r.city, r.country, r.title, r.category, ...r.aliases]
    .join(" ")
    .toLowerCase()
    .includes(q.toLowerCase());
function Select({ values, value, set, label }: any) {
  return (
    <select
      aria-label={label || values[0]}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {label && <option value="">{label}</option>}
      {values.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
}
function Badge({ r }) {
  return (
    <span className="badge" style={{ color: color(r.severity) }}>
      ● {r.severity}
    </span>
  );
}
function Entry({ r, open }) {
  return (
    <button className="entry" onClick={() => open(r)}>
      <div className="line">
        <Badge r={r} />
        <small>{date(r.reported)}</small>
      </div>
      <strong>
        {r.name}{" "}
        {["Officially confirmed", "Independently corroborated"].includes(
          r.verification,
        ) && <BadgeCheck size={14} />}
      </strong>
      <div>{r.title}</div>
      <small>
        {r.country} · {r.verification}
      </small>
      <span className="description">{r.summary}</span>
    </button>
  );
}
function Links({ r, demo }) {
  return r.sources.map((s) => (
    <p key={s.id}>
      {s.retracted ? "Retracted · " : ""}
      {demo ? (
        s.publisher
      ) : (
        <a href={s.url} target="_blank" rel="noreferrer">
          {s.publisher} — {s.title}
        </a>
      )}{" "}
      · {s.published} · {s.reliability}
    </p>
  ));
}
function Detail({ r, demo, profile }) {
  const [message, set] = state("");
  return (
    <>
      <Badge r={r} />
      <h2>{r.title}</h2>
      <button onClick={() => profile(r.bank)}>
        {r.name} <ChevronRight />
      </button>
      <p>
        {r.city}, {r.country} · Headquarters
      </p>
      <p>{r.summary}</p>
      {Object.entries({
        Classification: r.rationale,
        Verification: r.verification,
        Status: r.status,
        Category: r.category,
        Occurrence: r.occurred || "Unknown",
        "First report": r.reported,
        Updated: r.updated + " UTC",
        Ingested: r.created + " UTC",
        Operations: r.operations,
        Financial: r.financial,
        Customers: r.customers,
      }).map(([k, v]: any) => (
        <div className="field" key={k}>
          <small>{k}</small>
          {v}
        </div>
      ))}
      <h3>Developments</h3>
      {r.updates.map((u, i) => (
        <p key={i}>
          {u.at} UTC · {u.note}
        </p>
      ))}
      <h3>Sources</h3>
      <Links r={r} demo={demo} />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const note = new FormData(e.currentTarget).get("note");
          try {
            const res = await fetch("/api/correct", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: r.id, note }),
            });
            set(res.ok ? "Correction received" : "Unable to submit");
          } catch {
            set("Connection failed");
          }
        }}
      >
        <textarea
          name="note"
          required
          maxLength={1200}
          aria-label="Correction"
          placeholder="Describe an error without personal information"
        />
        <button>Report inaccuracy</button> {message}
      </form>
    </>
  );
}
function exportCSV(rows, demo) {
  rows = rows.map((r) => ({ ...r, mode: demo ? "Fictional demo" : "Live" }));
  const keys = [
    "mode",
    "name",
    "country",
    "city",
    "title",
    "category",
    "severity",
    "status",
    "verification",
    "reported",
    "occurred",
    "summary",
    "urls",
  ];
  const csv = [
    keys,
    ...rows.map((r) =>
      keys.map((k) =>
        k === "urls" ? r.sources.map((s) => s.url).join(" ") : r[k],
      ),
    ),
  ]
    .map((line) =>
      line
        .map(
          (v) =>
            '"' +
            String(v ?? "")
              .replace(/^(?=\s*[=+@-])/, "'")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = demo ? "atlas-demo.csv" : "atlas-live.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function Metrics({ rows }) {
  return (
    <section className="metrics">
      {[
        "Total incidents",
        "Major attacks",
        "Minor attacks",
        "Threats",
        "Countries",
      ].map((name, i) => {
        const Icon = [Activity, TriangleAlert, ShieldAlert, Radio, Globe2][i],
          c = ["#45bfff", ...colors.slice(0, 3), "#48d7bc"][i];
        const set =
          i > 0 && i < 4
            ? rows.filter((r) => r.severity === severity[i - 1])
            : rows;
        const total = (a) =>
          i === 4 ? unique(a.map((r) => r.country)).length : a.length;
        const data = unique(rows.map((r) => r.reported.slice(0, 7)))
          .slice(-15)
          .map((m) => total(set.filter((r) => r.reported.startsWith(m))));
        const points = data
          .map((n, j) => j * 7 + "," + (31 - (27 * n) / Math.max(1, ...data)))
          .join(" ");
        return (
          <article key={name}>
            <span>
              <Icon color={c} /> {name}
            </span>
            <b>{total(set)}</b>
            {data.length > 1 && (
              <svg viewBox="0 0 98 35" aria-label="Monthly reports">
                <defs>
                  <linearGradient id={"g" + i} x2="0" y2="1">
                    <stop stopColor={c} stopOpacity=".32" />
                    <stop offset="1" stopColor={c} stopOpacity="0" />
                  </linearGradient>
                </defs>
                <polygon
                  points={
                    "0,35 " + points + " " + (data.length - 1) * 7 + ",35"
                  }
                  fill={"url(#g" + i + ")"}
                />
                <polyline
                  points={points}
                  fill="none"
                  stroke={c}
                  strokeWidth="1.7"
                />
              </svg>
            )}
          </article>
        );
      })}
    </section>
  );
}
function App() {
  const [data, load] = state<any>(null),
    [error, fail] = state(false),
    [page, go] = state(0),
    [filters, set] = state<any>({}),
    [panel, show] = state(false),
    [feed, toggle] = state(true),
    [full, expand] = state(false),
    [selected, select] = state<any>(null),
    [group, cluster] = state([]),
    [bank, choose] = state(null),
    [query, type] = state(""),
    [searching, find] = state(false),
    [sort, order] = state("Newest"),
    [cards, view] = state(false),
    [offset, skip] = state(0),
    [tick, seek] = state(""),
    [playing, play] = state(false),
    [speed, rate] = state("1×"),
    [period, unit] = state("Monthly");
  const dialog = useRef<HTMLDialogElement>(null);
  async function refresh() {
    try {
      const r = await fetch("/api/public");
      if (!r.ok) throw Error();
      load(await r.json());
      fail(false);
    } catch {
      fail(true);
    }
  }
  function close() {
    select(null);
    cluster([]);
    find(false);
  }
  function reset() {
    set({});
    skip(0);
    play(false);
    seek("");
  }
  function nav(i) {
    go(i);
    choose(null);
    close();
    reset();
    show(false);
    expand(false);
    window.scrollTo(0, 0);
  }
  function profile(id) {
    nav(2);
    choose(id);
  }
  function open(r) {
    close();
    select(r);
    play(false);
  }
  function filter(k, v) {
    set({ ...filters, [k]: v });
    skip(0);
    seek("");
    play(false);
  }
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 60000);
    const key = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        close();
        find(true);
      }
      if (e.key === "Escape") {
        close();
        expand(false);
        show(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(id);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (selected || searching || group.length) dialog.current?.showModal();
    else dialog.current?.close();
  }, [selected, searching, group]);
  const all = data?.rows || [],
    banks = data?.banks || [],
    demo = data?.mode === "demo";
  const filtered = filterDates(all, filters.start, filters.end).filter((r) =>
    Object.entries(filters).every(
      ([k, v]) =>
        !v ||
        ["start", "end"].includes(k) ||
        (k === "q"
          ? search(r, v)
          : k === "source"
            ? r.sources.some((s) => s.type === v)
            : r[k] === v),
    ),
  );
  const len = period === "Monthly" ? 7 : 4;
  const bins = [];
  if (filtered.length) {
    const first = filtered.at(-1).reported,
      last = filtered[0].reported;
    const d = new Date(first.slice(0, len) + (len === 7 ? "-01" : "-01-01"));
    while (
      d.toISOString().slice(0, len) <= last.slice(0, len) &&
      bins.length < 12000
    ) {
      bins.push(d.toISOString().slice(0, len));
      d.setUTCMonth(d.getUTCMonth() + (len === 7 ? 1 : 12));
    }
  }
  const freq = bins.map(
    (b) => filtered.filter((r) => r.reported.startsWith(b)).length,
  );
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(
      () => {
        const n = bins.indexOf(tick) + 1;
        if (n >= bins.length) play(false);
        else seek(bins[n]);
      },
      900 / parseInt(speed),
    );
    return () => clearTimeout(timer);
  }, [playing, tick, speed, bins.length]);
  if (!data)
    return (
      <main>
        {error ? (
          <button onClick={refresh}>Connection failed · Retry</button>
        ) : (
          "Loading CyberThreat Atlas…"
        )}
      </main>
    );
  const rows = filtered.filter(
    (r) => !tick || r.reported.slice(0, len) <= tick,
  );
  if (sort === "Oldest") rows.reverse();
  if (sort === "Institution") rows.sort((a, b) => a.name.localeCompare(b.name));
  const fields = {
    name: "Institution",
    country: "Country",
    region: "Region",
    severity: "Severity",
    verification: "Verification",
    status: "Status",
    category: "Category",
    source: "Source type",
  };
  const dates = ["start", "end"].map((k, i) => (
    <label key={k}>
      {i ? "To" : "From"}{" "}
      <input
        type="date"
        value={filters[k] || ""}
        onChange={(e) => filter(k, e.target.value)}
      />
    </label>
  ));
  const form = (
    <div className="filters">
      <input
        placeholder="Filter reports"
        aria-label="Filter reports"
        value={filters.q || ""}
        onChange={(e) => filter("q", e.target.value)}
      />
      {Object.entries(fields).map(([k, label]) => (
        <Select
          key={k}
          label={label}
          values={unique([
            ...all.flatMap((r) =>
              k === "source" ? r.sources.map((s) => s.type) : r[k],
            ),
            ...(filters[k] ? [filters[k]] : []),
          ])}
          value={filters[k] || ""}
          set={(v) => filter(k, v)}
        />
      ))}
      {dates}
      <button onClick={reset}>Clear filters</button>
    </div>
  );
  const entries = (list) =>
    list.length ? (
      list.map((r) => <Entry key={r.id} r={r} open={open} />)
    ) : (
      <p className="empty">No reports in this selection.</p>
    );
  const active = Object.values(filters).filter(Boolean).length;
  const history = all.filter((r) => r.bank === bank),
    institution = banks.find((b) => b.id === bank);
  const chart = (key, list = rows, title = fields[key]) => {
    const pairs = counts(list, key) as any[];
    return (
      <article key={key}>
        <h3>{title}</h3>
        {pairs.map(([label, count]) => (
          <button
            key={label}
            className="bar"
            onClick={() => filter(key, filters[key] === label ? "" : label)}
          >
            <span>{label}</span>
            <i
              style={{
                width: (count / pairs[0][1]) * 100 + "%",
                background: color(label),
              }}
            />
            {count}
          </button>
        ))}
      </article>
    );
  };
  const periodSelect = (
    <Select
      values={["Monthly", "Yearly"]}
      value={period}
      set={(v) => {
        unit(v);
        seek("");
        play(false);
      }}
    />
  );
  const bars = (
    <div className="bars">
      {bins.map((b, i) => (
        <button
          key={b}
          title={b + " · " + freq[i] + " reports"}
          aria-label={b + " · " + freq[i] + " reports"}
          onClick={() => {
            seek(b);
            play(false);
          }}
          style={{
            height: Math.max(3, (100 * freq[i]) / Math.max(...freq, 1)) + "%",
            opacity: tick && tick < b ? 0.3 : 1,
          }}
        />
      ))}
    </div>
  );
  const sorting = (
    <Select
      value={sort}
      values={["Newest", "Oldest", "Institution"]}
      set={(v) => {
        order(v);
        skip(0);
      }}
    />
  );
  return (
    <>
      <header>
        <button className="brand" onClick={() => nav(0)}>
          <Shield />
          <span>
            CyberThreat <em>Atlas</em>
            <small>Global Banking Cyber Intelligence</small>
          </span>
        </button>
        <nav>
          {pages.map((n, i) => {
            const Icon = icons[i];
            return (
              <button
                key={n}
                title={n}
                aria-label={n}
                onClick={() => nav(i)}
                className={page === i ? "active" : ""}
              >
                <Icon />
                {i < 5 && n}
              </button>
            );
          })}
        </nav>
        <button
          title="Search"
          onClick={() => {
            type("");
            find(true);
          }}
        >
          <Search />
          <kbd>⌘ K</kbd>
        </button>
        <b className="mode">{demo ? "Demo mode" : "Live data"}</b>
      </header>
      <main className={full ? "full" : ""}>
        {(error || data.stale) && (
          <p role="alert">
            Data may be stale ·{" "}
            {error
              ? "Refresh failed"
              : "No recent successful collection for all sources"}
          </p>
        )}
        {[0, 3].includes(page) && !full && <Metrics rows={rows} />}
        {page === 0 && (
          <>
            <section className={"workspace " + (!feed || full ? "wide" : "")}>
              <article className="map">
                <Suspense fallback={<p>Loading globe…</p>}>
                  <Earth
                    rows={rows}
                    color={color}
                    country={(v) => filter("country", v)}
                    pick={(list) =>
                      list.length === 1 ? open(list[0]) : cluster(list)
                    }
                    focus={selected}
                    full={full}
                    expand={() => expand(!full)}
                  />
                </Suspense>
                <div className="mapHead line">
                  <h2>
                    <Globe2 /> Global overview {full && demo ? "· Demo" : ""}
                  </h2>
                  <div className="row">
                    {active > 0 && (
                      <button onClick={reset}>
                        {filters.country || active + " active"} ×
                      </button>
                    )}
                    <button onClick={() => show(!panel)}>
                      <SlidersHorizontal /> Filters
                    </button>
                    {!full && (
                      <button title="Toggle feed" onClick={() => toggle(!feed)}>
                        <PanelRight />
                      </button>
                    )}
                  </div>
                </div>
                {panel && form}
                <div className="legend">
                  {severity.map((s) => (
                    <button
                      key={s}
                      className={filters.severity === s ? "active" : ""}
                      onClick={() =>
                        filter("severity", filters.severity === s ? "" : s)
                      }
                    >
                      <span style={{ color: color(s) }}>●</span>
                      {s}
                    </button>
                  ))}
                </div>
                {!rows.length && (
                  <button className="noData" onClick={reset}>
                    No reports · Reset
                  </button>
                )}
              </article>
              {feed && !full && (
                <article className="feed">
                  <div className="line">
                    <h2>
                      <Radio /> Intelligence feed
                    </h2>
                    {sorting}
                  </div>
                  <div className="scroll">{entries(rows)}</div>
                  <button
                    className="link"
                    onClick={() => {
                      show(false);
                      go(1);
                      seek("");
                      play(false);
                    }}
                  >
                    View incident explorer <ChevronRight />
                  </button>
                </article>
              )}
            </section>
            {!full && (
              <article className="timeline">
                <div className="line">
                  <h2>
                    <Clock3 />{" "}
                    {tick ? "Playback · " + tick : "Historical timeline"}
                  </h2>
                  <div className="row">
                    {dates}
                    {periodSelect}
                  </div>
                </div>
                <div className="row">
                  <button
                    className="play"
                    disabled={!bins.length}
                    title={playing ? "Pause" : "Play"}
                    onClick={() => {
                      if (!playing && (!tick || tick === bins.at(-1)))
                        seek(bins[0]);
                      play(!playing);
                    }}
                  >
                    {playing ? <Pause /> : <Play />}
                  </button>
                  <button
                    title="Reset playback"
                    onClick={() => {
                      seek("");
                      play(false);
                    }}
                  >
                    <RotateCcw />
                  </button>
                  <Select
                    values={["1×", "2×", "4×"]}
                    value={speed}
                    set={rate}
                  />
                  <div className="track">
                    {bars}
                    <input
                      type="range"
                      aria-label="Playback position"
                      min="0"
                      max={Math.max(0, bins.length - 1)}
                      value={
                        tick ? bins.indexOf(tick) : Math.max(0, bins.length - 1)
                      }
                      onChange={(e) => {
                        seek(bins[+e.target.value]);
                        play(false);
                      }}
                    />
                    <small className="line">
                      {bins[0]}
                      <span>Publication dates</span>
                      {bins.at(-1)}
                    </small>
                  </div>
                </div>
              </article>
            )}
          </>
        )}
        {page === 1 && (
          <>
            <h1>Incident explorer</h1>
            {form}
            <div className="row">
              <strong>{rows.length} reports</strong>
              {sorting}
              <button onClick={() => view(!cards)}>
                {cards ? "Table" : "Cards"}
              </button>
              <button onClick={() => exportCSV(rows, demo)}>
                <Download /> CSV
              </button>
            </div>
            {cards ? (
              <section className="cards">
                {entries(rows.slice(offset, offset + 12))}
              </section>
            ) : (
              <article className="table">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Reported",
                        "Institution",
                        "Country",
                        "Title",
                        "Severity",
                        "Verification",
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(offset, offset + 12).map((r) => (
                      <tr key={r.id} onClick={() => open(r)}>
                        <td>{r.reported}</td>
                        <td>
                          <button>{r.name}</button>
                        </td>
                        <td>{r.country}</td>
                        <td>{r.title}</td>
                        <td>
                          <Badge r={r} />
                        </td>
                        <td>{r.verification}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!rows.length && <p>No reports found.</p>}
              </article>
            )}
            <div className="row">
              <button disabled={!offset} onClick={() => skip(offset - 12)}>
                Previous
              </button>
              {1 + offset / 12} / {Math.max(1, Math.ceil(rows.length / 12))}
              <button
                disabled={offset + 12 >= rows.length}
                onClick={() => skip(offset + 12)}
              >
                Next
              </button>
            </div>
          </>
        )}
        {page === 2 && (
          <>
            <h1>Banking institutions</h1>
            {institution ? (
              <>
                <button onClick={() => choose(null)}>← All institutions</button>
                <h2>{institution.name}</h2>
                <p>
                  {institution.type} · {institution.city}, {institution.country}{" "}
                  ·{" "}
                  {institution.website ? (
                    <a href={institution.website}>Official website</a>
                  ) : (
                    "Website unavailable"
                  )}
                </p>
                <p>
                  {severity
                    .map(
                      (s) =>
                        s +
                        " " +
                        history.filter((r) => r.severity === s).length,
                    )
                    .join(" • ")}
                </p>
                <h3>Reporting history</h3>
                <section className="cards">
                  {history.map((r) => (
                    <article key={r.id}>
                      <Entry r={r} open={open} />
                      <p>{r.updates.at(-1)?.note}</p>
                      <Links r={r} demo={demo} />
                    </article>
                  ))}
                </section>
              </>
            ) : (
              <>
                <input
                  aria-label="Find bank"
                  placeholder="Find bank or city"
                  value={filters.q || ""}
                  onChange={(e) => filter("q", e.target.value)}
                />
                <section className="cards">
                  {banks
                    .filter((b) => search(b, filters.q || ""))
                    .map((b) => (
                      <button key={b.id} onClick={() => profile(b.id)}>
                        <Landmark />
                        {b.name} · {b.country}
                      </button>
                    ))}
                </section>
              </>
            )}
            <p>Report counts do not measure bank security.</p>
          </>
        )}
        {page === 3 && (
          <>
            <h1>Public reporting trends</h1>
            <p>
              Changes in reporting may reflect source coverage.{" "}
              {unique(rows.map((r) => r.bank)).length} institutions represented.
            </p>
            {form}
            <article>
              <div className="line">
                <h3>Reports by publication date {tick && "through " + tick}</h3>
                {periodSelect}
              </div>
              {bars}
              <div className="line">
                {bins[0]}
                <button onClick={() => seek("")}>All periods</button>
                {bins.at(-1)}
              </div>
            </article>
            <section className="cards">
              {[
                "severity",
                "verification",
                "category",
                "country",
                "region",
                "status",
              ].map((k) => chart(k))}
              {chart(
                "source",
                rows.flatMap((r) =>
                  unique(r.sources.map((s) => s.type)).map((source) => ({
                    source,
                  })),
                ),
                "Incidents by source type",
              )}
            </section>
          </>
        )}
        {page === 4 && (
          <article className="prose">
            <h1>Methodology & sources</h1>
            <h3>Collection and verification</h3>
            <p>
              Approved RSS feeds are checked every {data.minutes} minutes in
              live mode. Editors review candidate headlines, original links,
              dates and institution matches. Official confirmation comes from a
              primary authority. Independent corroboration requires separate
              evidence. Single reports and unverified claims remain labelled.
              Matching URLs and similar dated titles are checked before merging
              coverage.
            </p>
            <h3>Severity and status</h3>
            <p>
              Major attacks have confirmed material consequences. Minor attacks
              have verified limited impact. Threats report warnings or attempts
              without confirmed compromise. Insufficient evidence stays
              unclassified. Resolution does not reduce severity.
            </p>
            <h3>Geography and history</h3>
            <p>
              Markers use institution headquarters, never attack origins.
              Clusters show report counts and the first report’s severity in the
              current sort. Playback uses first publication dates even when
              occurrence is unknown. Public reports are incomplete and may
              change. Submit corrections inside any report for editorial review.
            </p>
            <h3>Published sources</h3>
            {unique(all.flatMap((r) => r.sources.map((s) => s.publisher))).join(
              " · ",
            ) || "None published"}
          </article>
        )}
        {page === 5 && (
          <article className="prose">
            <h1>About CyberThreat Atlas</h1>
            <p>
              Explore public reporting on banking cybersecurity across
              countries, institutions and time. This independent project has no
              affiliation with the banks shown. It has no access to bank
              networks.
            </p>
            <p>
              Demo mode uses fictional institutions and simulated events. Live
              mode contains only editorially published records.
            </p>
            <button onClick={() => nav(4)}>Read methodology</button>
          </article>
        )}
        {page === 6 && <Admin data={data} refresh={refresh} />}
        <footer>
          {demo
            ? "Demo · Fictional institutions and reports"
            : "Last successful sync · " +
              (data.last ? data.last + " UTC" : "Never")}{" "}
          · Headquarters locations · Periodic public reporting only ·
          Independent and unaffiliated
        </footer>
      </main>
      <dialog
        ref={dialog}
        onCancel={close}
        className={searching ? "search" : ""}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <section>
          <div className="line">
            <strong>
              {demo ? "Demo · Fictional data" : "CyberThreat Atlas"}
            </strong>
            <button title="Close" onClick={close}>
              <X />
            </button>
          </div>
          {searching ? (
            <div
              onKeyDown={(e) => {
                const nodes = Array.from(
                  e.currentTarget.querySelectorAll<HTMLElement>("input,button"),
                );
                const i = nodes.indexOf(document.activeElement as HTMLElement);
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  nodes[
                    (i + (e.key === "ArrowUp" ? -1 : 1) + nodes.length) %
                      nodes.length
                  ].focus();
                }
                if (e.key === "Enter" && !i) nodes[1]?.click();
              }}
            >
              <input
                autoFocus
                ref={(el) => {
                  if (el && !query) el.focus();
                }}
                placeholder="Search bank, city, country or incident…"
                value={query}
                onChange={(e) => type(e.target.value)}
              />
              <h3>Institutions</h3>
              {banks
                .filter((b) => search(b, query))
                .slice(0, 4)
                .map((b) => (
                  <button key={b.id} onClick={() => profile(b.id)}>
                    {b.name} · {b.city}
                  </button>
                ))}
              <h3>Incidents</h3>
              {all.some((r) => search(r, query))
                ? all
                    .filter((r) => search(r, query))
                    .slice(0, 10)
                    .map((r) => (
                      <Entry
                        key={r.id}
                        r={r}
                        open={() => {
                          nav(0);
                          open(r);
                        }}
                      />
                    ))
                : demo
                  ? "No demo matches. This view only contains fictional banks. Real incidents require a verified source and publication in live mode."
                  : "No published reports match this search."}
            </div>
          ) : selected ? (
            <Detail
              key={selected.id}
              r={selected}
              demo={demo}
              profile={profile}
            />
          ) : (
            <>
              <h2>Selected reports</h2>
              {entries(group)}
            </>
          )}
        </section>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
