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
  posted_at?: string;
  valid_through?: string;
  application_status?: string | null;
  skills: string[];
  matched_skills: string[];
  missing_skills: string[];
  match_reasons: string[];
  location: string;
  salary: string;
  source: string;
  description?: string;
  experience_min?: number | null;
  experience_max?: number | null;
  experience_evidence?: string;
  experience_status?: string;
  details_status?: string;
};
type Result = {
  jobs: Job[];
  report: string;
  review_required: boolean;
  proposed_queries: string[];
  broadened: boolean;
  warnings: string[];
  quality: {
    candidates?: number;
    filtered?: number;
    duplicates?: number;
    excluded?: Record<string, number>;
  };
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
  const [windowDays, setWindowDays] = useState(0);
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [now, setNow] = useState(0);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState("recent");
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
        setNow(Date.now());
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
    setWindowDays(0);
    setMatchedOnly(false);
    setVerifiedOnly(false);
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
  async function approve(queries: string[]) {
    setBusy(true);
    setError("");
    try {
      const response = await api<{ workflow_id: string }>(
        `/job-results/${workflowId}/review`,
        { method: "POST", body: JSON.stringify({ queries }) },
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
  useEffect(() => {
    if (!result) return;
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [result]);
  const available = (result?.jobs || []).filter((job) => {
    if (!job.valid_through) return true;
    const deadline = Date.parse(
      job.valid_through.length === 10
        ? job.valid_through + "T23:59:59.999Z"
        : job.valid_through,
    );
    return !Number.isFinite(deadline) || deadline > now;
  });
  const sorted = available
    .filter(
      (job) =>
        !windowDays ||
        Date.parse(job.posted_at || "") >= now - windowDays * 86400000,
    )
    .filter((job) => !matchedOnly || job.matched_skills.length > 0)
    .filter(
      (job) => !verifiedOnly || job.experience_status === "meets_requirement",
    )
    .slice()
    .sort((a, b) =>
      sortBy === "recent"
        ? (Date.parse(b.posted_at || "") || 0) -
            (Date.parse(a.posted_at || "") || 0) || b.score - a.score
        : sortBy === "score"
          ? b.score - a.score
          : a.company.localeCompare(b.company),
    );
  const missing = Object.entries(
    sorted.reduce<Record<string, number>>((counts, job) => {
      for (const skill of job.missing_skills || [])
        counts[skill] = (counts[skill] || 0) + 1;
      return counts;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  return (
    <main className="max-w-5xl mx-auto px-4 py-10 space-y-6">
      <header className="search-hero rounded-3xl p-6 sm:p-10">
        <p
          className="text-xs uppercase tracking-widest"
          style={{ color: "var(--accent)" }}
        >
          JOB SEARCH
        </p>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mt-4 max-w-xl leading-tight">
          Find a role that fits you.
        </h1>
        <p
          className="mt-3 text-sm max-w-2xl"
          style={{ color: "var(--text-secondary)" }}
        >
          Compare recent openings against your experience and skills. Save a
          shortlist and track each application.
        </p>
        <div className="flex gap-3 mt-5">
          <Link
            href="/applications"
            className="btn-primary px-4 py-2 rounded-xl text-sm"
          >
            Workspace →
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
        <section className="glass job-card rounded-2xl p-5 sm:p-6 space-y-4">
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
      <form
        onSubmit={search}
        className="glass rounded-2xl p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-[var(--accent)]">
              Build your shortlist
            </p>
            <h2 className="text-xl font-semibold mt-1">
              What comes next for you?
            </h2>
          </div>
          <span className="tag rounded-full px-3 py-1 text-xs">
            {activeSites.length}{" "}
            {activeSites.length === 1 ? "source" : "sources"} selected
          </span>
        </div>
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
              step="any"
              value={experience}
              onChange={(e) => setExperience(Number(e.target.value))}
              className={field}
            />
          </label>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Jobs with a stated minimum above your experience are excluded.
          Listings with missing requirements are marked for your review.
        </p>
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
                  Automatically search related titles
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
            Broadening keeps your experience, location and remote preferences.
            Related roles are labelled so you can review their requirements.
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
        <section
          className="glass job-card rounded-2xl p-5 sm:p-6 space-y-4"
          aria-live="polite"
        >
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
            Search related titles while keeping your location, remote and
            minimum score filters. Strict matching still requires all original
            role terms.
          </p>
          <div className="flex flex-wrap gap-2">
            {result.proposed_queries.length > 1 && (
              <button
                disabled={running}
                onClick={() => approve(result.proposed_queries)}
                className="btn-primary px-4 py-2 rounded-xl text-sm"
              >
                Search all suggested titles
              </button>
            )}
            {result.proposed_queries.map((proposal) => (
              <button
                disabled={running}
                key={proposal}
                onClick={() => approve([proposal])}
                className="btn-ghost px-4 py-2 rounded-xl text-sm"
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
                {sorted.length}{" "}
                {sorted.length === 1 ? "opportunity" : "opportunities"}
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
              <option value="recent">Newest postings first</option>
              <option value="score">Best evidence match</option>
              <option value="company">Company name</option>
            </select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ["Listings reviewed", result.quality?.candidates || 0],
              [
                "Experience exclusions",
                result.quality?.excluded?.experience || 0,
              ],
              [
                "Known experience fit",
                available.filter(
                  (job) => job.experience_status === "meets_requirement",
                ).length,
              ],
              [
                "Experience needs review",
                available.filter(
                  (job) => job.experience_status !== "meets_requirement",
                ).length,
              ],
            ].map(([label, count]) => (
              <div className="glass rounded-xl p-4" key={label}>
                <p className="text-2xl font-semibold tracking-tight">{count}</p>
                <p className="text-xs mt-1 text-[var(--text-secondary)]">
                  {label}
                </p>
              </div>
            ))}
          </div>
          <div className="glass rounded-2xl p-4 space-y-3">
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Posting age"
            >
              <span className="text-sm font-medium mr-2">Posted</span>
              {[0, 1, 7, 30].map((days) => (
                <button
                  key={days}
                  type="button"
                  aria-pressed={windowDays === days}
                  onClick={() => setWindowDays(days)}
                  className={`rounded-xl px-3 py-2 text-xs ${windowDays === days ? "btn-primary" : "btn-ghost"}`}
                >
                  {days === 0
                    ? "Any time"
                    : days === 1
                      ? "Last 24 hours"
                      : `Last ${days} days`}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                />
                Known experience fit only
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={matchedOnly}
                  onChange={(e) => setMatchedOnly(e.target.checked)}
                />
                At least one matching skill
              </label>
              {(windowDays > 0 || verifiedOnly || matchedOnly) && (
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    setWindowDays(0);
                    setVerifiedOnly(false);
                    setMatchedOnly(false);
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Showing {sorted.length} of {available.length} listings.{" "}
              {windowDays > 0 && "Listings without a posting date are hidden."}
              {result.quality?.excluded?.expired ||
              available.length < result.jobs.length
                ? " Listings past their published deadline are excluded."
                : ""}
            </p>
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
              {available.length
                ? "No jobs match this combination. Clear filters to see all available listings."
                : result.quality?.candidates
                  ? "No listings passed every filter."
                  : "The selected sources returned no readable listings. Try another source or retry later."}
              {Object.entries(result.quality?.excluded ?? {})
                .filter(([, count]) => count > 0)
                .map(([filter, count]) => (
                  <span key={filter} className="block mt-1">
                    {count} excluded by{" "}
                    {filter === "remote" ? "remote-only preference" : filter}
                  </span>
                ))}
            </p>
          )}
          <div className="grid md:grid-cols-2 gap-4">
            {sorted.map((job) => (
              <article
                key={job.url}
                className="glass job-card rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div>
                    <p
                      className="text-xs uppercase tracking-wide"
                      style={{ color: "var(--accent)" }}
                    >
                      {job.company || "Company not listed"}
                    </p>
                    <h3 className="font-semibold text-lg mt-1">{job.title}</h3>
                    {job.match_reasons?.[0]?.startsWith("Related role:") && (
                      <p className="text-xs mt-2 text-[var(--amber)]">
                        {job.match_reasons[0]}
                      </p>
                    )}
                  </div>
                  <span
                    className={`rounded-lg px-2 py-1 text-xs shrink-0 ${job.experience_status === "meets_requirement" ? "tag-matched" : "tag"}`}
                  >
                    {job.experience_status === "meets_requirement"
                      ? "Minimum met"
                      : "Check experience"}
                  </span>
                </div>
                <p
                  className="text-sm"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {job.location || "Location not listed"} · {job.source}
                  {job.salary ? ` · ${job.salary}` : ""}
                </p>
                <div
                  className="rounded-xl p-3 text-xs"
                  style={{
                    background:
                      job.experience_status === "meets_requirement"
                        ? "var(--green-soft)"
                        : "var(--amber-soft)",
                  }}
                >
                  <p className="font-semibold">
                    {job.experience_status === "meets_requirement" &&
                    job.experience_min != null
                      ? `Requires ${job.experience_min}${job.experience_max != null ? ` to ${job.experience_max}` : "+"} years of experience`
                      : "Experience requirement needs review"}
                  </p>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    {job.experience_status === "meets_requirement"
                      ? "Your experience meets the extracted minimum. Review the other requirements before applying."
                      : job.experience_min != null
                        ? "The senior title may require more overall experience than the years quoted below. Check the original posting."
                        : "We could not confirm the experience requirement. Check the original posting."}
                  </p>
                  {job.experience_evidence && (
                    <p className="mt-2 italic break-words">
                      {job.experience_evidence}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  <span
                    className="text-xs w-full"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {job.posted_at
                      ? "Posted " + new Date(job.posted_at).toLocaleDateString()
                      : "Posting date unavailable"}
                  </span>
                  {job.skills.map((skill) => (
                    <span
                      key={skill}
                      className={`rounded-md px-2 py-1 text-xs ${job.matched_skills.some((matched) => matched.trim().toLowerCase() === skill.trim().toLowerCase()) ? "tag-matched" : "tag"}`}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {job.skills.length
                    ? `${job.matched_skills.length} of ${job.skills.length} listed skills matched`
                    : "No explicit skills extracted. Review the posting before applying."}
                </p>
                {job.missing_skills.length > 0 && (
                  <p className="text-xs text-[var(--amber)]">
                    Skills to review - {job.missing_skills.join(", ")}
                  </p>
                )}
                <details className="border-t border-[var(--border)] pt-3">
                  <summary className="text-xs cursor-pointer font-medium">
                    {job.details_status === "complete"
                      ? "Read job description"
                      : "Available posting details"}
                  </summary>
                  <p className="text-xs mt-2 text-[var(--text-secondary)]">
                    {job.details_status === "complete"
                      ? "Description retrieved from the posting."
                      : "Full posting could not be retrieved. The information below may be incomplete."}
                  </p>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed mt-3 max-h-96 overflow-y-auto">
                    {job.description ||
                      "No description available. Open the original listing to review the requirements."}
                  </p>
                </details>
                <details>
                  <summary
                    className="text-xs cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    Why this matches
                  </summary>
                  <p className="text-xs mt-2">
                    Role and skill score {Math.round(job.score * 100)}%.
                    Experience is checked separately.
                  </p>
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
                      {job.application_status ? (
                        <Link
                          href="/applications"
                          className="btn-ghost text-xs px-3 py-2 rounded-lg"
                        >
                          {job.application_status === "saved"
                            ? "Saved to workspace"
                            : `Workspace - ${job.application_status}`}
                        </Link>
                      ) : (
                        <SaveJob
                          job={job}
                          onSaved={() =>
                            setRun((prev) => {
                              if (!prev?.result) return prev;
                              return {
                                ...prev,
                                result: {
                                  ...prev.result,
                                  jobs: prev.result.jobs.map((item) =>
                                    item.url === job.url
                                      ? { ...item, application_status: "saved" }
                                      : item,
                                  ),
                                },
                              };
                            })
                          }
                        />
                      )}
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
            Skills mentioned in the visible roles that are missing from your
            profile. Some may be optional.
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
      {result?.report && sorted.length === result.jobs.length && (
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
