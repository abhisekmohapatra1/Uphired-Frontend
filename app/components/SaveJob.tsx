"use client";
import { useState } from "react";
import { api } from "../lib/api";

export default function SaveJob({
  job,
  onSaved,
}: {
  onSaved?: () => void;
  job: {
    title: string;
    company: string;
    url: string;
    location?: string;
    source?: string;
  };
}) {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  async function save() {
    setState("saving");
    setError("");
    try {
      await api("/applications", {
        method: "POST",
        body: JSON.stringify({
          title: job.title,
          company: job.company || "Not listed",
          url: job.url,
          location: job.location || "",
          source: job.source || "",
        }),
      });
      setState("saved");
      onSaved?.();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not save job";
      if (message.includes("already")) setState("saved");
      else {
        setState("idle");
        setError(message);
      }
    }
  }
  return (
    <div>
      <button
        onClick={save}
        disabled={state !== "idle"}
        className="btn-ghost text-xs px-3 py-1.5 rounded-lg"
      >
        {state === "saved"
          ? "Saved to workspace"
          : state === "saving"
            ? "Saving…"
            : "Save job"}
      </button>
      {error && (
        <p
          role="alert"
          className="text-xs mt-1"
          style={{ color: "var(--red)" }}
        >
          {error}
        </p>
      )}
    </div>
  );
}
