const CACHE = "pt-web-bundle";

export interface VersionManifest {
  version: string;
  builtAt: string;
  files: string[];
}

function pagesUrl(path: string): string {
  return `${__PAGES_ORIGIN__}/${path.replace(/^\.\//, "")}`;
}

export async function checkForWebUpdate(): Promise<string | null> {
  try {
    const res = await fetch(pagesUrl("version.json"), { cache: "no-store" });
    if (!res.ok) return null;
    const remote = (await res.json()) as VersionManifest;
    const current = localStorage.getItem("pt.ota.version") || __APP_VERSION__;
    if (!remote.version || remote.version === current) return null;
    const cache = await caches.open(CACHE);
    for (const file of remote.files) {
      const fileRes = await fetch(pagesUrl(file), { cache: "no-store" });
      if (!fileRes.ok) throw new Error(`Failed to fetch ${file}`);
      await cache.put(pagesUrl(file), fileRes.clone());
      await cache.put(`./${file}`, fileRes);
    }
    localStorage.setItem("pt.ota.pending", remote.version);
    localStorage.setItem("pt.ota.manifest", JSON.stringify(remote));
    return remote.version;
  } catch {
    return null;
  }
}

export async function activatePendingBundle(): Promise<boolean> {
  const pending = localStorage.getItem("pt.ota.pending");
  if (!pending) return false;
  localStorage.setItem("pt.ota.version", pending);
  localStorage.removeItem("pt.ota.pending");
  return true;
}

export function runningVersion(): string {
  return localStorage.getItem("pt.ota.version") || __APP_VERSION__;
}
