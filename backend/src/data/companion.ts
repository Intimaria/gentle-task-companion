export type Species = "cat" | "dog" | "capybara" | "bird";

export interface AnimalImage {
  species: Species;
  url: string;
}

interface Source {
  url: string;
  extract: (data: unknown) => string;
}

// Fuentes sin API key. `bird` (Nuthatch) necesita key → se agrega más adelante.
const SOURCES: Partial<Record<Species, Source>> = {
  cat: { url: "https://api.thecatapi.com/v1/images/search", extract: (d) => (d as { url: string }[])[0].url },
  dog: { url: "https://api.thedogapi.com/v1/images/search", extract: (d) => (d as { url: string }[])[0].url },
  capybara: { url: "https://api.capy.lol/v1/capybara?json=true", extract: (d) => (d as { data: { url: string } }).data.url },
};

export function isSpecies(s: string): s is Species {
  return s === "cat" || s === "dog" || s === "capybara" || s === "bird";
}

/** True para especies que ya tienen fuente configurada (sin key). */
export function isSupported(s: string): boolean {
  return s in SOURCES;
}

export async function getRandomAnimal(species: string): Promise<AnimalImage> {
  const src = SOURCES[species as Species];
  if (!src) throw new Error(`unsupported species: ${species}`);
  const res = await fetch(src.url);
  if (!res.ok) throw new Error(`animal API responded ${res.status}`);
  const data = await res.json();
  // Normalizada: siempre https y siempre de un host permitido (si no, el handler responde 502).
  return { species: species as Species, url: normalizeImageUrl(species, src.extract(data)) };
}

// ---------------------------------------------------------------------------
// Guardar animalitos sin SSRF.
// SSRF (server-side request forgery): que el backend descargue una URL elegida por quien
// hace el pedido. Por eso solo se aceptan imágenes de los hosts de cada API, por https,
// sin seguir redirecciones, con tiempo y tamaño acotados.

/** La URL no es de un host permitido para la especie (→ 400). */
export class InvalidImageUrlError extends Error {}
/** El host respondió, pero no con una imagen aceptable (→ 400). */
export class ImageRejectedError extends Error {}

// Hosts reales de las imágenes (verificados el 2026-12-16): las APIs devuelven URLs de su CDN.
const IMAGE_RULES: Partial<Record<Species, { host: RegExp; path?: RegExp }>> = {
  cat: { host: /^cdn\d*\.thecatapi\.com$/ },
  dog: { host: /^cdn\d*\.thedogapi\.com$/ },
  capybara: { host: /^api\.capy\.lol$/, path: /^\/v1\/capybara\/\d+$/ },
};

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TIMEOUT_MS = 5000;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

/** Devuelve la URL en https si es de un host permitido para la especie; si no, lanza InvalidImageUrlError. */
export function normalizeImageUrl(species: string, raw: string): string {
  const rule = IMAGE_RULES[species as Species];
  if (!rule) throw new InvalidImageUrlError(`unsupported species: ${species}`);
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new InvalidImageUrlError("invalid url");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new InvalidImageUrlError("invalid scheme");
  if (u.username || u.password || u.port) throw new InvalidImageUrlError("credentials or port not allowed");
  if (!rule.host.test(u.hostname)) throw new InvalidImageUrlError(`host not allowed for ${species}`);
  if (rule.path && !rule.path.test(u.pathname)) throw new InvalidImageUrlError(`path not allowed for ${species}`);
  u.protocol = "https:"; // capy.lol devuelve http; por https responde igual
  u.hash = "";
  return u.toString();
}

/** Descarga una imagen ya normalizada: sin redirecciones, con tiempo, tipo y tamaño acotados. */
export async function downloadImage(url: string): Promise<{ body: Uint8Array; contentType: string }> {
  const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`fetch image responded ${res.status}`);

  const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) throw new ImageRejectedError("not an image");

  const declared = Number(res.headers.get("content-length") || "0");
  if (declared > MAX_IMAGE_BYTES) throw new ImageRejectedError("image too large");
  if (!res.body) throw new ImageRejectedError("empty body");

  // La cabecera puede mentir o faltar: el límite se controla mientras se lee.
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw new ImageRejectedError("image too large");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    body.set(c, offset);
    offset += c.byteLength;
  }
  return { body, contentType };
}
