/**
 * Shared plumbing for the client toolkit (/toolkit/*).
 *
 * Every tool keeps its whole state in one localStorage key, saves on every
 * keystroke, can be backed up to a file and opened again, and downloads in a
 * format people can use: Excel for the cashflow and the OKRs (numbers you keep
 * updating), PDF for the plan and the OKRs (a page to share). Nothing
 * leaves the browser until the client presses "Send to Carla". That keeps
 * client numbers out of this (public) repo and off any server we run.
 */

export const KEYS = {
  plan: "cl-toolkit-plan",
  cashflow: "cl-toolkit-cashflow",
  okr: "cl-toolkit-okr",
} as const;

export const uid = () => Math.random().toString(36).slice(2, 10);

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const num = (v: unknown) => {
  const n = parseFloat(String(v ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

const randFmt = new Intl.NumberFormat("en-ZA", { maximumFractionDigits: 0 });
export const rand = (n: number) => (n < 0 ? "–R" : "R") + randFmt.format(Math.abs(Math.round(n)));
export const pct = (n: number) => (Number.isFinite(n) ? `${Math.round(n)}%` : "–");

const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-ZA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function load<T>(key: string): { data: T; savedAt: string } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null");
    return raw?.data ? raw : null;
  } catch {
    return null;
  }
}

export function status(text: string) {
  document.querySelectorAll<HTMLElement>("[data-tk-status]").forEach((s) => (s.textContent = text));
}

/**
 * Ask the browser to keep this site's storage even when the disk fills up, so
 * a client's entries aren't silently cleared. Browsers may say no (Safari
 * still clears storage for sites not visited in 7 days); the backup file
 * stays the backstop for that.
 */
let askedToPersist = false;
function keepStorage() {
  if (askedToPersist) return;
  askedToPersist = true;
  try { void navigator.storage?.persist?.().catch(() => {}); } catch {}
}

export function save(key: string, data: unknown) {
  keepStorage();
  const savedAt = new Date().toISOString();
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt, data }));
    status(`Saved in this browser, ${stamp(savedAt)}.`);
  } catch {
    status("This browser isn't saving. Back up to a file before you close the tab.");
  }
}

export function welcome(savedAt: string) {
  status(`Welcome back. Your work from ${stamp(savedAt)} is filled in.`);
}

export function download(filename: string, body: BlobPart, type = "application/json") {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Wires the Download / Back up / Open / Start over buttons in the toolkit bar. */
export function wireBar(opts: {
  key: string;
  filename: string;
  get: () => unknown;
  set: (data: any) => void;
  reset: () => void;
  /** Build and download the files the page offers. */
  exports?: { excel?: () => Promise<void>; pdf?: () => Promise<void> };
}) {
  const bar = document.querySelector<HTMLElement>("[data-tk-bar]");
  if (!bar) return;
  bar.querySelector("[data-tk-download]")?.addEventListener("click", () => {
    download(`${opts.filename}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ tool: opts.key, data: opts.get() }, null, 2));
  });
  const file = bar.querySelector<HTMLInputElement>("[data-tk-file]");
  bar.querySelector("[data-tk-load]")?.addEventListener("click", () => file?.click());
  file?.addEventListener("change", async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      if (parsed?.tool !== opts.key || !parsed.data) throw new Error("wrong file");
      opts.set(parsed.data);
      save(opts.key, opts.get());
      status(`Loaded ${f.name}.`);
    } catch {
      status("That file isn't one of these. Use a file this page downloaded.");
    }
    file.value = "";
  });
  // Any button marked data-tk-export (the bar's, or one further down the page) downloads the file.
  document.querySelectorAll<HTMLButtonElement>("[data-tk-export]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const run = opts.exports?.[btn.dataset.tkExport as "excel" | "pdf"];
      if (!run || btn.disabled) return;
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Preparing…";
      try {
        await run();
        status("Downloaded. Check your downloads folder.");
      } catch (err) {
        console.error(err);
        status("That download didn't work. Try again, or send it to Carla instead.");
      } finally {
        btn.disabled = false;
        btn.textContent = label;
      }
    }),
  );
  bar.querySelector("[data-tk-reset]")?.addEventListener("click", () => {
    if (!confirm("Clear everything on this page and start again? Back up to a file first if you want to keep it.")) return;
    try { localStorage.removeItem(opts.key); } catch {}
    opts.reset();
    status("Cleared. Starting fresh.");
  });
}

/** Fills the hidden fields of the "Send to Carla" form just before it posts. */
export function wireSend(summary: () => string, get: () => unknown) {
  const form = document.querySelector<HTMLFormElement>("form[data-tk-send]");
  if (!form) return;
  form.addEventListener("submit", () => {
    (form.elements.namedItem("summary") as HTMLTextAreaElement).value = summary();
    (form.elements.namedItem("data") as HTMLTextAreaElement).value = JSON.stringify(get());
  });
}

/** Debounced re-render + save, so typing stays smooth on a phone. */
export function debounce<T extends (...a: any[]) => void>(fn: T, ms = 150) {
  let t: number | undefined;
  return (...a: Parameters<T>) => {
    clearTimeout(t);
    t = window.setTimeout(() => fn(...a), ms);
  };
}
