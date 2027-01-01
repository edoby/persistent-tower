import { activatePendingBundle, checkForWebUpdate, type VersionManifest } from "./ota/update";

async function loadCachedBundle(): Promise<boolean> {
  const raw = localStorage.getItem("pt.ota.manifest");
  const version = localStorage.getItem("pt.ota.version");
  if (!raw || !version || version === __APP_VERSION__) return false;
  try {
    const manifest = JSON.parse(raw) as VersionManifest;
    const cache = await caches.open("pt-web-bundle");
    const css = manifest.files.find((f) => f.endsWith(".css"));
    const js = manifest.files.find((f) => f.endsWith("game.js"));
    if (!js) return false;
    if (css) {
      const cssRes = (await cache.match(`${__PAGES_ORIGIN__}/${css}`)) || (await cache.match(`./${css}`));
      if (cssRes) {
        const href = URL.createObjectURL(await cssRes.blob());
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        document.head.appendChild(link);
      }
    }
    const jsRes = (await cache.match(`${__PAGES_ORIGIN__}/${js}`)) || (await cache.match(`./${js}`));
    if (!jsRes) return false;
    const src = URL.createObjectURL(await jsRes.blob());
    await import(/* @vite-ignore */ src);
    return true;
  } catch {
    return false;
  }
}

async function boot(): Promise<void> {
  const activated = await activatePendingBundle();
  const loaded = activated || localStorage.getItem("pt.ota.version") !== __APP_VERSION__
    ? await loadCachedBundle()
    : false;
  if (!loaded) await import("./main");
  void checkForWebUpdate();
}

void boot();
