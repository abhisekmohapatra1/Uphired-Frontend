export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = localStorage.getItem("token");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const response = await fetch(`/api${path}`, { ...options, headers });
  if (!response.ok) {
    if (response.status === 401 && localStorage.getItem("token") === token) {
      localStorage.removeItem("token");
      window.dispatchEvent(new Event("auth-change"));
    }
    const body = await response.json().catch(() => ({}));
    throw new ApiError(
      response.status,
      response.status === 401
        ? "Please sign in to continue."
        : response.status >= 500
          ? "The server could not complete the request. Please try again."
          : typeof body.detail === "string"
            ? body.detail
            : "Please check the entered values.",
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export async function fetchFile(path: string, signal?: AbortSignal) {
  const response = await fetch(`/api${path}`, {
    signal,
    headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` },
  });
  if (!response.ok)
    throw new ApiError(
      response.status,
      response.status === 401
        ? "Please sign in to continue."
        : "Could not open the file. Please try again.",
    );
  return response.blob();
}

export async function download(path: string, filename: string) {
  const url = URL.createObjectURL(await fetchFile(path));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeJobUrl(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
