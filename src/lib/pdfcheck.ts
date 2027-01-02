const privateHost = (h: string) =>
  !h.includes(".") ||
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) ||
  h.endsWith(".local") ||
  h.endsWith(".internal") ||
  /^\d+\.\d+\.\d+\.\d+$/.test(h);

export const isPublicHttps = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !privateHost(u.hostname);
  } catch {
    return false;
  }
};

// Only keep a manual link if it opens, is on the public internet, and is a PDF.
export async function checkPdf(url: string): Promise<string | null> {
  try {
    if (!isPublicHttps(url)) return null;
    const u = new URL(url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    let res = await fetch(url, { method: "HEAD", redirect: "follow", signal: ctrl.signal });
    if (!res.ok) res = await fetch(url, { method: "GET", headers: { Range: "bytes=0-0" }, redirect: "follow", signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok || !isPublicHttps(res.url)) return null;
    const type = res.headers.get("content-type") ?? "";
    return type.includes("pdf") || u.pathname.toLowerCase().endsWith(".pdf") ? url : null;
  } catch {
    return null;
  }
}
