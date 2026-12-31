import { getFreshIdToken } from "./firebase";

const SESSION_STORAGE_KEY = "licetSessionToken";

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

let onUnauthorized: (() => void) | null = null;
let memorySessionToken: string | null = readStoredToken();

export function hasStoredSessionToken(): boolean {
  return Boolean(memorySessionToken || readStoredToken());
}

export function setAuthToken(token: string | null) {
  memorySessionToken = token;
  try {
    if (token) {
      localStorage.setItem(SESSION_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export async function getActiveAuthToken(): Promise<string | null> {
  if (!memorySessionToken) {
    memorySessionToken = readStoredToken();
  }
  if (memorySessionToken) return memorySessionToken;
  return getFreshIdToken();
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

type ApiOptions = {
  method?: string;
  body?: unknown;
  form?: FormData;
  public?: boolean;
};

export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (!opts.public) {
    const token = await getActiveAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  const init: RequestInit = {
    method: opts.method || (opts.body !== undefined || opts.form ? "POST" : "GET"),
    headers,
  };

  if (opts.form) {
    init.body = opts.form;
  } else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(opts.body);
  }

  const res = await fetch(`/api${path}`, init);
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // empty response
  }

  if (res.status === 401 && !opts.public && onUnauthorized) {
    setAuthToken(null);
    onUnauthorized();
    throw new Error("Your sign-in session has ended. Please sign in again.");
  }

  if (!res.ok) {
    throw new Error(String(data.error || "Something went wrong. Please try again."));
  }

  return data as T;
}

export async function streamChat(
  body: Record<string, unknown>,
  callbacks: {
    onDelta: (text: string) => void;
    onDone?: (sources: Array<{ url: string; title?: string }>) => void;
  },
  signal?: AbortSignal
): Promise<string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = await getActiveAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch("/api/chat/stream", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
  });

  if (res.status === 401 && onUnauthorized) {
    setAuthToken(null);
    onUnauthorized();
    throw new Error("Your sign-in session has ended. Please sign in again.");
  }

  if (!res.ok || !res.body) {
    let msg = "Could not reach the AI assistant.";
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) msg = data.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(msg);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";
  let sources: Array<{ url: string; title?: string }> = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIdx: number;
    while ((sepIdx = buffer.indexOf("\n\n")) !== -1) {
      const rawEvent = buffer.slice(0, sepIdx).trim();
      buffer = buffer.slice(sepIdx + 2);
      if (!rawEvent.startsWith("data:")) continue;
      const jsonStr = rawEvent.slice(5).trim();
      if (!jsonStr) continue;
      let evt: { type?: string; text?: string; sources?: Array<{ url: string; title?: string }>; error?: string };
      try {
        evt = JSON.parse(jsonStr);
      } catch {
        continue;
      }
      if (evt.type === "delta" && evt.text) {
        fullText += evt.text;
        callbacks.onDelta(evt.text);
      } else if (evt.type === "done") {
        if (Array.isArray(evt.sources)) sources = evt.sources;
      } else if (evt.type === "error") {
        throw new Error(evt.error || "Could not generate an answer.");
      }
    }
  }

  callbacks.onDone?.(sources);
  return fullText;
}

export async function fetchAuthorizedPdfBytes(paperId: number): Promise<Uint8Array> {
  const headers: Record<string, string> = {};
  const token = await getActiveAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api/papers/${paperId}/pdf`, { headers });
  if (!res.ok) {
    let msg = "Unable to open PDF.";
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) msg = data.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(msg);
  }
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

export async function fetchAuthorizedPdfUrl(paperId: number): Promise<string> {
  const bytes = await fetchAuthorizedPdfBytes(paperId);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: "application/pdf" });
  return URL.createObjectURL(blob);
}

export async function downloadAuthorizedPdf(paperId: number, fallbackName: string): Promise<void> {
  const headers: Record<string, string> = {};
  const token = await getActiveAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api/papers/${paperId}/pdf?download=1`, { headers });
  if (!res.ok) {
    let msg = "Unable to download PDF.";
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) msg = data.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = fallbackName.endsWith(".pdf") ? fallbackName : `${fallbackName}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function todayLocalDate(): string {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}
