"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("auth-change", callback);
  window.addEventListener("theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("auth-change", callback);
    window.removeEventListener("theme-change", callback);
  };
}

export default function Nav() {
  const router = useRouter();
  const loggedIn = useSyncExternalStore(
    subscribe,
    () => !!localStorage.getItem("token"),
    () => false,
  );
  const dark = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem("theme") !== "light",
    () => false,
  );
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  return (
    <nav
      aria-label="Main navigation"
      className="sticky top-0 z-40 border-b"
      style={{
        background: "var(--nav-bg)",
        borderColor: "var(--border)",
        backdropFilter: "blur(16px)",
      }}
    >
      <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 min-h-16 px-4 py-3">
        <Link href="/" className="font-bold text-lg">
          Up<span style={{ color: "var(--accent)" }}>Hired</span>
        </Link>
        <div className="flex items-center gap-0 sm:gap-1 text-xs sm:text-sm whitespace-nowrap">
          <Link href="/" className="px-3 py-2 rounded-lg">
            Search
          </Link>
          <Link href="/applications" className="px-3 py-2 rounded-lg">
            Workspace
          </Link>
          <Link href="/profile" className="px-3 py-2 rounded-lg">
            Profile
          </Link>
          <button
            aria-label={dark ? "Use light theme" : "Use dark theme"}
            className="btn-ghost px-3 py-2 rounded-lg"
            onClick={() => {
              localStorage.setItem("theme", dark ? "light" : "dark");
              window.dispatchEvent(new Event("theme-change"));
            }}
          >
            {dark ? "☀" : "☾"}
          </button>
          {loggedIn ? (
            <button
              className="btn-ghost px-3 py-2 rounded-lg"
              onClick={() => {
                localStorage.removeItem("token");
                localStorage.removeItem("user_id");
                localStorage.removeItem("active-search");
                window.dispatchEvent(new Event("auth-change"));
                router.replace("/auth");
              }}
            >
              Sign out
            </button>
          ) : (
            <Link href="/auth" className="btn-primary px-3 py-2 rounded-lg">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
