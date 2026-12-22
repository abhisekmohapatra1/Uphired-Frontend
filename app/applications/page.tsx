"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, download } from "../lib/api";

const stages = [
  "saved",
  "applied",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
] as const;
type Stage = (typeof stages)[number];
type Application = {
  id: number;
  title: string;
  company: string;
  url: string;
  location: string;
  status: Stage;
  notes: string;
  follow_up: string | null;
  version: number;
  updated_at: string;
};
type Summary = {
  total: number;
  counts: Record<Stage, number>;
  follow_ups_due: number;
};
type Activity = { id: number; message: string; created_at: string };
const stageColors: Record<Stage, string> = {
  saved: "var(--text-secondary)",
  applied: "var(--accent)",
  interview: "var(--amber)",
  offer: "var(--green)",
  rejected: "var(--red)",
  withdrawn: "var(--text-secondary)",
};
const fieldClass = "input w-full px-3 py-2.5 rounded-xl text-sm";

function ApplicationCard({
  item,
  onChange,
  onError,
}: {
  item: Application;
  onChange: () => void;
  onError: (message: string) => void;
}) {
  const [notes, setNotes] = useState(item.notes);
  const [followUp, setFollowUp] = useState(item.follow_up || "");
  const [stage, setStage] = useState(item.status);
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const changed =
    notes !== item.notes ||
    followUp !== (item.follow_up || "") ||
    stage !== item.status;
  async function save() {
    setBusy(true);
    try {
      await api(`/applications/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          version: item.version,
          status: stage,
          notes,
          follow_up: followUp || null,
        }),
      });
      onChange();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    try {
      await api(`/applications/${item.id}`, { method: "DELETE" });
      onChange();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }
  async function history() {
    if (activity) {
      setActivity(null);
      return;
    }
    try {
      setActivity(await api<Activity[]>(`/applications/${item.id}/events`));
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not load activity");
    }
  }
  return (
    <article className="glass rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <p
            className="text-xs uppercase tracking-wider"
            style={{ color: "var(--accent)" }}
          >
            {item.company}
          </p>
          <h2 className="font-semibold text-lg mt-1">{item.title}</h2>
          <span
            className="inline-flex rounded-full border px-2.5 py-1 text-xs capitalize mt-2"
            style={{
              color: stageColors[item.status],
              borderColor: "var(--border)",
            }}
          >
            {item.status}
          </span>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {item.location || "Location not listed"}
          </p>
        </div>
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost rounded-lg px-3 py-2 text-sm self-start"
        >
          View listing ↗
        </a>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-xs space-y-1 block">
          Stage
          <select
            aria-label="Stage"
            value={stage}
            onChange={(e) => setStage(e.target.value as Stage)}
            className={fieldClass}
          >
            {stages.map((s) => (
              <option value={s} key={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs space-y-1 block">
          Follow-up date
          <input
            type="date"
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
            className={fieldClass}
          />
        </label>
      </div>
      <label className="block text-xs space-y-1">
        Private notes
        <textarea
          maxLength={10000}
          rows={3}
          placeholder="Interview notes, contacts, or your next step…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={fieldClass}
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn-primary px-4 py-2 rounded-lg text-sm"
          onClick={save}
          disabled={busy || !changed}
        >
          {busy ? "Working…" : "Save changes"}
        </button>
        <button
          className="btn-ghost px-3 py-2 rounded-lg text-sm"
          onClick={history}
          aria-expanded={activity !== null}
        >
          Activity
        </button>
        <button
          className="btn-ghost px-3 py-2 rounded-lg text-sm ml-auto"
          onClick={() => setConfirmDelete(!confirmDelete)}
          disabled={busy}
        >
          Remove
        </button>
      </div>
      <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
        Updated{" "}
        {new Date(
          item.updated_at.endsWith("Z")
            ? item.updated_at
            : item.updated_at + "Z",
        ).toLocaleDateString()}
      </p>
      {confirmDelete && (
        <div
          className="rounded-xl p-3 text-sm space-y-2"
          style={{ background: "var(--red-soft)" }}
        >
          <p>Remove this application and its activity history?</p>
          <button
            className="btn-ghost px-3 py-2 rounded-lg"
            disabled={busy}
            onClick={remove}
          >
            Yes, remove
          </button>
          <button className="px-3 py-2" onClick={() => setConfirmDelete(false)}>
            Keep it
          </button>
        </div>
      )}
      {activity && (
        <ol
          className="text-xs space-y-2 border-t pt-3"
          style={{ borderColor: "var(--border)" }}
        >
          {activity.map((event) => (
            <li key={event.id}>
              <span style={{ color: "var(--text-secondary)" }}>
                {new Date(event.created_at + "Z").toLocaleString()} ·{" "}
              </span>
              {event.message}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export default function ApplicationsPage() {
  const [includeNotes, setIncludeNotes] = useState(false);
  const [items, setItems] = useState<Application[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const refresh = () => setRevision((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      setNeedsSignIn(false);
      try {
        const params = new URLSearchParams({
          q: query,
          offset: String(page * 12),
          limit: "12",
          overdue: String(overdue),
        });
        if (stage) params.set("status", stage);
        const [result, stats] = await Promise.all([
          api<{ items: Application[]; total: number }>(
            `/applications?${params}`,
          ),
          api<Summary>("/applications/summary"),
        ]);
        if (!cancelled) {
          setItems(result.items);
          setTotal(result.total);
          setSummary(stats);
          if (page > 0 && result.items.length === 0) setPage((p) => p - 1);
        }
      } catch (e) {
        if (!cancelled) {
          setNeedsSignIn(e instanceof ApiError && e.status === 401);
          setError(
            e instanceof Error ? e.message : "Could not load applications",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, stage, overdue, page, revision]);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await api("/applications", {
        method: "POST",
        body: JSON.stringify({
          ...Object.fromEntries(form),
          follow_up: form.get("follow_up") || null,
        }),
      });
      setAdding(false);
      setPage(0);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save application");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-10 space-y-6">
      <header className="flex flex-wrap justify-between gap-4 items-center">
        <div>
          <p
            className="text-xs uppercase tracking-widest"
            style={{ color: "var(--accent)" }}
          >
            Your next chapter
          </p>
          <h1 className="text-3xl font-bold mt-2">Application workspace</h1>
          <p
            className="text-sm mt-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Keep every opportunity, conversation, and next step in one place.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            className="btn-ghost px-4 py-2.5 rounded-xl text-sm"
            onClick={async () => {
              try {
                await download(
                  `/applications/export?${new URLSearchParams({ include_notes: String(includeNotes), q: query, overdue: String(overdue), ...(stage ? { status: stage } : {}) })}`,
                  "uphired-applications.csv",
                );
              } catch (e) {
                setError(e instanceof Error ? e.message : "Export failed");
              }
            }}
          >
            Export CSV
          </button>
          <button
            className="btn-primary px-4 py-2.5 rounded-xl text-sm"
            onClick={() => setAdding(!adding)}
            aria-expanded={adding}
          >
            + Add application
          </button>
        </div>
      </header>
      <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
        Export all matching applications to Excel or Google Sheets. Private
        notes are excluded by default.
      </p>
      <label className="flex gap-2 items-center text-sm">
        <input
          type="checkbox"
          checked={includeNotes}
          onChange={(e) => setIncludeNotes(e.target.checked)}
        />
        Include private notes in CSV
      </label>
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ["Opportunities", summary.total],
            ["Applied", summary.counts.applied],
            ["Interviews", summary.counts.interview],
            ["Offers", summary.counts.offer],
          ].map(([label, count]) => (
            <div className="glass rounded-2xl p-5" key={label}>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {label}
              </p>
              <p className="text-3xl font-semibold mt-2">{count}</p>
            </div>
          ))}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl p-4 text-sm"
          style={{ background: "var(--red-soft)", color: "var(--red)" }}
        >
          {error}{" "}
          {needsSignIn ? (
            <Link href="/auth" className="underline">
              Sign in
            </Link>
          ) : (
            <button onClick={refresh} className="ml-4 underline">
              Retry
            </button>
          )}
        </div>
      )}
      {adding && (
        <form onSubmit={add} className="glass rounded-2xl p-5 space-y-4">
          <h2 className="font-semibold">Add an opportunity</h2>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Found a job elsewhere? Track it here too.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            {[
              ["title", "Job title"],
              ["company", "Company"],
              ["url", "Listing URL"],
              ["location", "Location (optional)"],
            ].map(([name, label]) => (
              <label key={name} className="text-xs space-y-1">
                {label}
                <input
                  name={name}
                  type={name === "url" ? "url" : "text"}
                  required={name !== "location"}
                  maxLength={name === "url" ? 2000 : 255}
                  className={fieldClass}
                  placeholder={name === "url" ? "https://…" : ""}
                />
              </label>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-xs space-y-1">
              Initial stage
              <select
                name="status"
                defaultValue="applied"
                className={fieldClass}
              >
                {stages.map((s) => (
                  <option key={s} value={s}>
                    {s[0].toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs space-y-1">
              Follow-up date
              <input type="date" name="follow_up" className={fieldClass} />
            </label>
          </div>
          <label className="block text-xs space-y-1">
            Private notes
            <textarea
              name="notes"
              maxLength={10000}
              rows={3}
              className={fieldClass}
              placeholder="Contact details, application reference, or next steps"
            />
          </label>
          <button
            className="btn-primary px-4 py-2 rounded-xl text-sm"
            disabled={busy}
          >
            {busy ? "Saving…" : "Save application"}
          </button>
        </form>
      )}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          aria-label="Search applications"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          placeholder="Search roles or companies…"
          className="input flex-1 min-w-48 px-4 py-3 rounded-xl text-sm"
        />
        <select
          aria-label="Filter by stage"
          value={stage}
          onChange={(e) => {
            setStage(e.target.value);
            setPage(0);
          }}
          className="select px-4 py-3 rounded-xl text-sm"
        >
          <option value="">All stages</option>
          {stages.map((s) => (
            <option key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <label className="flex gap-2 text-sm items-center">
          <input
            type="checkbox"
            checked={overdue}
            onChange={(e) => {
              setOverdue(e.target.checked);
              setPage(0);
            }}
          />
          Follow-ups due{summary ? ` (${summary.follow_ups_due})` : ""}
        </label>
      </div>
      {loading ? (
        <p role="status" className="text-sm py-10 text-center">
          Loading your workspace…
        </p>
      ) : !error && items.length === 0 ? (
        <div className="glass rounded-2xl p-12 text-center space-y-3">
          <h2 className="text-xl font-semibold">
            {summary?.total
              ? "No matching applications"
              : "Your next opportunity starts here"}
          </h2>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {summary?.total
              ? "Try another filter or search term."
              : "Save a search result or add a job to start tracking your progress."}
          </p>
          <Link
            href="/"
            className="inline-block btn-primary px-5 py-2.5 rounded-xl text-sm"
          >
            Find opportunities
          </Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {items.map((item) => (
            <ApplicationCard
              key={`${item.id}-${item.version}`}
              item={item}
              onChange={refresh}
              onError={setError}
            />
          ))}
        </div>
      )}
      {total > 12 && (
        <div className="flex justify-center items-center gap-4 text-sm">
          <button
            className="btn-ghost px-4 py-2 rounded-lg"
            disabled={page === 0 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </button>
          <span>
            Page {page + 1} of {Math.ceil(total / 12)}
          </span>
          <button
            className="btn-ghost px-4 py-2 rounded-lg"
            disabled={(page + 1) * 12 >= total || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </main>
  );
}
