"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, safeJobUrl } from "./lib/api";
import SaveJob from "./components/SaveJob";

type Job = {
  title: string;
  company: string;
  score: number;
  url: string;
  skills: string[];
  matched_skills: string[];
  missing_skills: string[];
  match_reasons: string[];
  location: string;
  salary: string;
  source: string;
};
type Result = {
  jobs: Job[];
  report: string;
  review_required: boolean;
  proposed_queries: string[];
  broadened: boolean;
  warnings: string[];
  quality: { candidates?: number; filtered?: number; duplicates?: number };
};
type Run = {
  status: "running" | "done" | "error" | "cancelled";
  logs: string[];
  current_node?: string;
  result?: Result;
  error?: string;
};
type History = {
  id: string;
  query: string;
  status: string;
  created_at: string;
  count: number;
};
const sites = [
  "linkedin",
  "remoteok",
  "indeed",
  "naukri",
  "wellfound",
  "ycombinator",
];
const field = "input w-full px-3 py-2.5 rounded-xl text-sm";

export default function Home() {
  const [query, setQuery] = useState("");
  const [skills, setSkills] = useState("");
  const [experience, setExperience] = useState(0);
  const [activeSites, setActiveSites] = useState([
    "linkedin",
    "remoteok",
    "indeed",
  ]);
  const [broadening, setBroadening] = useState("review");
  const [relevance, setRelevance] = useState("balanced");
  const [location, setLocation] = useState("");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [minScore, setMinScore] = useState(0);
  const [workflowId, setWorkflowId] = useState("");
  const [pollRevision, setPollRevision] = useState(0);
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sortBy, setSortBy] = useState("score");
  const [history, setHistory] = useState<History[] | null>(null);
  const running = busy || run?.status === "running";

  useEffect(() => {
    const timer = setTimeout(
      () => setWorkflowId(localStorage.getItem("active-search") || ""),
      0,
    );
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!workflowId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    async function poll() {
      try {
        const next = await api<Run>(`/job-results/${workflowId}`);
        if (stopped) return;
        failures = 0;
        setRun(next);
        setError("");
        if (next.status === "running") timer = setTimeout(poll, 1500);
        else localStorage.removeItem("active-search");
      } catch (e) {
        if (stopped) return;
        failures += 1;
        setError(e instanceof Error ? e.message : "Could not load search");
        if (failures < 3) timer = setTimeout(poll, 2500);
        else {
          setRun((previous) =>
            previous?.status === "running"
              ? {
                  ...previous,
                  status: "error",
                  error:
                    "Connection interrupted. Open Recent searches to reconnect.",
                }
              : previous,
          );
        }
      }
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [workflowId, pollRevision]);

  function attach(id: string) {
    localStorage.setItem("active-search", id);
    setRun({ status: "running", logs: [] });
    setWorkflowId(id);
    setHistory(null);
    setPollRevision((value) => value + 1);
  }
  async function search(event: React.FormEvent) {
    event.preventDefault();
    if (running) return;
    setBusy(true);
    setError("");
    try {
      const response = await api<{ workflow_id: string }>("/search-jobs", {
        method: "POST",
        body: JSON.stringify({
          query,
          skills: skills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          experience_years: experience,
          sites: activeSites,
          broadening_mode: broadening,
          relevance_mode: relevance,
          location,
          remote_only: remoteOnly,
          min_score: minScore / 100,
        }),
      });
      attach(response.workflow_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }
  async function approve(proposal: string) {
    setBusy(true);
    setError("");
    try {
      const response = await api<{ workflow_id: string }>(
        `/job-results/${workflowId}/review`,
        { method: "POST", body: JSON.stringify({ queries: [proposal] }) },
      );
      attach(response.workflow_id);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not start broader search",
      );
    } finally {
      setBusy(false);
    }
  }
  async function loadHistory() {
    try {
      setHistory(await api<History[]>("/search-history"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load history");
    }
  }
  const result = run?.result;
  const sorted = [...(result?.jobs || [])].sort((a, b) =>
    sortBy === "score" ? b.score - a.score : a.company.localeCompare(b.company),
  );
  const missing = Object.entries(
    (result?.jobs || []).reduce<Record<string, number>>((counts, job) => {
      for (const skill of job.missing_skills || [])
        counts[skill] = (counts[skill] || 0) + 1;
      return counts;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  return (
    <main className="max-w-5xl mx-auto px-4 py-10 space-y-6">
      <header className="glass rounded-2xl p-6 sm:p-8">
        <p
          className="text-xs uppercase tracking-widest"
          style={{ color: "var(--accent)" }}
        >
          Search with intent. Apply with confidence.
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold mt-3">
          Find a role that fits you.
        </h1>
        <p
          className="mt-3 text-sm max-w-2xl"
          style={{ color: "var(--text-secondary)" }}
        >
          Search six sources, understand why a job matches, and keep your next
          steps in one workspace.
        </p>
        <div className="flex gap-3 mt-5">
          <Link
            href="/applications"
            className="btn-primary px-4 py-2 rounded-xl text-sm"
          >
            Your workspace →
          </Link>
          <button
            onClick={loadHistory}
            className="btn-ghost px-4 py-2 rounded-xl text-sm"
          >
            Recent searches
          </button>
        </div>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-xl p-4 text-sm"
          style={{ background: "var(--red-soft)", color: "var(--red)" }}
        >
          {error}
          {error.includes("sign in") && (
            <>
              {" "}
              <Link href="/auth" className="underline">
                Sign in
              </Link>
            </>
          )}
        </p>
      )}
      {history && (
        <section className="glass rounded-2xl p-5 space-y-3">
          <div className="flex justify-between">
            <h2 className="font-semibold">Recent searches</h2>
            <button
              onClick={() => setHistory(null)}
              aria-label="Close recent searches"
            >
              ×
            </button>
          </div>
          {history.length === 0 && (
            <p className="text-sm">Your completed searches will appear here.</p>
          )}
          {history.map((item) => (
            <button
              disabled={running}
              onClick={() => attach(item.id)}
              className="w-full text-left rounded-xl p-3 flex justify-between gap-3 hover:bg-[var(--bg-input)]"
              key={item.id}
            >
              <span className="text-sm">
                {item.query}
                <span
                  className="block text-xs"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {new Date(item.created_at + "Z").toLocaleString()}
                </span>
              </span>
              <span className="text-xs">
                {item.status} · {item.count} results
              </span>
            </button>
          ))}
        </section>
      )}
      <form onSubmit={search} className="glass rounded-2xl p-6 space-y-5">
        <button
          type="button"
          className="btn-ghost px-3 py-2 rounded-xl text-xs"
          onClick={async () => {
            try {
              const profile = await api<{
                skills: string[];
                experience_years: number;
              }>("/profile/me");
              setSkills((profile.skills || []).join(", "));
              setExperience(profile.experience_years || 0);
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Could not load profile",
              );
            }
          }}
        >
          Use skills and experience from my profile
        </button>
        <label className="block text-sm space-y-2">
          Role title
          <input
            required
            minLength={2}
            maxLength={200}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Python backend developer"
            className={field}
          />
        </label>
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
          Use a role title here. Put location in its own field for more precise
          matching.
        </p>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block text-sm space-y-2">
            Your skills, separated by commas
            <input
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              className={field}
            />
          </label>
          <label className="block text-sm space-y-2">
            Years of experience
            <input
              type="number"
              min={0}
              max={50}
              value={experience}
              onChange={(e) => setExperience(Number(e.target.value))}
              className={field}
            />
          </label>
        </div>
        <fieldset>
          <legend className="text-sm mb-2">Sources</legend>
          <div className="flex flex-wrap gap-2">
            {sites.map((site) => (
              <button
                type="button"
                aria-pressed={activeSites.includes(site)}
                key={site}
                onClick={() =>
                  setActiveSites((previous) =>
                    previous.includes(site)
                      ? previous.filter((s) => s !== site)
                      : [...previous, site],
                  )
                }
                className="px-3 py-2 rounded-xl text-xs border capitalize"
                style={{
                  borderColor: activeSites.includes(site)
                    ? "var(--accent)"
                    : "var(--border)",
                  background: activeSites.includes(site)
                    ? "var(--accent-soft)"
                    : "transparent",
                }}
              >
                {site === "ycombinator" ? "YC Jobs" : site}
              </button>
            ))}
          </div>
        </fieldset>
        <details
          className="rounded-xl border p-4"
          style={{ borderColor: "var(--border)" }}
        >
          <summary className="text-sm cursor-pointer">
            Search controls · relevance, location, and broadening
          </summary>
          <div className="grid sm:grid-cols-2 gap-4 mt-4">
            <label className="block text-xs space-y-2">
              Relevance
              <select
                className={field}
                value={relevance}
                onChange={(e) => setRelevance(e.target.value)}
              >
                <option value="balanced">
                  Balanced — partial role keyword coverage
                </option>
                <option value="strict">
                  Strict — all role keywords required
                </option>
              </select>
            </label>
            <label className="block text-xs space-y-2">
              When there are no relevant results
              <select
                className={field}
                value={broadening}
                onChange={(e) => setBroadening(e.target.value)}
              >
                <option value="review">Ask me before broadening</option>
                <option value="auto">
                  Automatically try role synonyms once
                </option>
                <option value="off">Keep the exact search only</option>
              </select>
            </label>
            <label className="block text-xs space-y-2">
              Required location text
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={100}
                placeholder="e.g. Bengaluru (blank = any)"
                className={field}
              />
            </label>
            <label className="block text-xs space-y-2">
              Minimum evidence score: {minScore}%
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="w-full mt-3"
              />
            </label>
            <label className="text-sm flex gap-2 items-center">
              <input
                type="checkbox"
                checked={remoteOnly}
                onChange={(e) => setRemoteOnly(e.target.checked)}
              />
              Only listings marked remote
            </label>
          </div>
          <p
            className="text-xs mt-4"
            style={{ color: "var(--text-secondary)" }}
          >
            Location filters require matching source text. Broadening never
            removes these filters or changes your original ranking criteria.
          </p>
        </details>
        <button
          disabled={running || !activeSites.length || !query.trim()}
          className="btn-primary w-full py-3 rounded-xl text-sm"
        >
          {running ? "Searching…" : "Find opportunities"}
        </button>
      </form>
      {run && (
        <section className="glass rounded-2xl p-5 space-y-3" aria-live="polite">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold capitalize">
              {run.status === "running"
                ? `Searching · ${run.current_node || "starting"}`
                : `Search ${run.status === "done" ? "complete" : run.status}`}
            </h2>
            {run.status === "running" && (
              <button
                className="btn-ghost text-sm px-3 py-2 rounded-lg"
                onClick={async () => {
                  try {
                    await api(`/job-results/${workflowId}/cancel`, {
                      method: "POST",
                    });
                  } catch (e) {
                    setError(
                      e instanceof Error ? e.message : "Could not cancel",
                    );
                  }
                }}
              >
                Cancel search
              </button>
            )}
          </div>
          {run.error && (
            <p role="alert" className="text-sm" style={{ color: "var(--red)" }}>
              {run.error}
            </p>
          )}
          <details>
            <summary className="text-xs cursor-pointer">
              Execution log ({run.logs.length})
            </summary>
            <ol className="mt-3 text-xs font-mono max-h-48 overflow-auto space-y-1">
              {run.logs.map((log, index) => (
                <li key={index}>{log}</li>
              ))}
            </ol>
          </details>
        </section>
      )}
      {result?.review_required && (
        <section
          className="rounded-2xl p-6 space-y-3 border"
          style={{
            background: "var(--amber-soft)",
            borderColor: "var(--amber)",
          }}
        >
          <h2 className="font-semibold">Your review is needed</h2>
          <p className="text-sm">
            No listings passed your filters. Approve a broader query to try
            another search. We will still rank against your original role and
            preserve your location preferences.
          </p>
          <div className="flex flex-wrap gap-2">
            {result.proposed_queries.map((proposal) => (
              <button
                disabled={running}
                key={proposal}
                onClick={() => approve(proposal)}
                className="btn-primary px-4 py-2 rounded-xl text-sm"
              >
                Approve “{proposal}”
              </button>
            ))}
          </div>
          <p className="text-xs">
            You can also edit the form and start a new search, or leave these
            suggestions unapproved.
          </p>
        </section>
      )}
      {result && (
        <section className="space-y-4">
          <div className="flex flex-wrap justify-between gap-3 items-center">
            <div>
              <h2 className="text-xl font-semibold">
                {sorted.length} relevant opportunities
              </h2>
              <p
                className="text-xs mt-1"
                style={{ color: "var(--text-secondary)" }}
              >
                {result.quality?.candidates || 0} candidates ·{" "}
                {result.quality?.filtered || 0} filtered ·{" "}
                {result.quality?.duplicates || 0} duplicates removed
                {result.broadened ? " · Broadened search" : ""}
              </p>
            </div>
            <select
              aria-label="Sort results"
              className="select px-3 py-2 rounded-xl text-sm"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="score">Best evidence match</option>
              <option value="company">Company name</option>
            </select>
          </div>
          {result.warnings.length > 0 && (
            <details
              className="text-sm rounded-xl p-4"
              style={{ background: "var(--amber-soft)" }}
            >
              <summary className="cursor-pointer">
                Source warnings ({result.warnings.length})
              </summary>
              <ul className="mt-2 space-y-1">
                {result.warnings.map((warning, i) => (
                  <li key={i}>{warning}</li>
                ))}
              </ul>
            </details>
          )}
          {sorted.length === 0 && (
            <p className="glass rounded-2xl p-8 text-center text-sm">
              No listings met your criteria. Try a simpler role title or review
              your filters.
            </p>
          )}
          <div className="grid md:grid-cols-2 gap-4">
            {sorted.map((job) => (
              <article
                key={job.url}
                className="glass rounded-2xl p-5 space-y-3"
              >
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <p
                      className="text-xs uppercase tracking-wide"
                      style={{ color: "var(--accent)" }}
                    >
                      {job.company || "Company not listed"}
                    </p>
                    <h3 className="font-semibold text-lg mt-1">{job.title}</h3>
                  </div>
                  <span className="tag-matched rounded-lg px-2 py-1 text-sm whitespace-nowrap">
                    {Math.round(job.score * 100)}%
                  </span>
                </div>
                <p
                  className="text-sm"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {job.location || "Location not listed"} · {job.source}
                  {job.salary ? ` · ${job.salary}` : ""}
                </p>
                <div className="flex flex-wrap gap-1">
                  {job.skills.map((skill) => (
                    <span
                      key={skill}
                      className="tag rounded-md px-2 py-1 text-xs"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
                <details>
                  <summary
                    className="text-xs cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    Why this matches
                  </summary>
                  <ul className="text-xs space-y-1 mt-2">
                    {job.match_reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                  {job.missing_skills.length > 0 && (
                    <p className="text-xs mt-2">
                      Not in your skill list: {job.missing_skills.join(", ")}
                    </p>
                  )}
                </details>
                <div className="flex flex-wrap gap-2 pt-1">
                  {safeJobUrl(job.url) && (
                    <>
                      <a
                        href={job.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-primary text-xs px-3 py-2 rounded-lg"
                      >
                        View original listing ↗
                      </a>
                      <SaveJob job={job} />
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {missing.length > 0 && (
        <section className="glass rounded-2xl p-6">
          <h2 className="font-semibold">Skills to explore</h2>
          <p
            className="text-xs mt-1 mb-4"
            style={{ color: "var(--text-secondary)" }}
          >
            Listed requirements absent from your skill list, ordered by
            frequency. These are not inferred requirements.
          </p>
          <div className="flex flex-wrap gap-2">
            {missing.map(([skill, count]) => (
              <span className="tag rounded-lg px-3 py-2 text-xs" key={skill}>
                {skill} · {count} listing{count === 1 ? "" : "s"}
              </span>
            ))}
          </div>
        </section>
      )}
      {result?.report && (
        <section className="glass rounded-2xl p-6">
          <h2 className="font-semibold mb-3">Search summary</h2>
          <p
            className="whitespace-pre-wrap text-sm leading-relaxed"
            style={{ color: "var(--text-secondary)" }}
          >
            {result.report}
          </p>
        </section>
      )}
    </main>
  );
}
