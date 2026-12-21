// Gatito que la persona quiso guardar sin sesión: se recuerda durante el login
// (sessionStorage) y se guarda solo al volver.
const KEY = "gentle-pending-cat";

export interface PendingCat {
  catId: string;
  phrase: string;
}

export function setPendingCat(p: PendingCat): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
}

/** Devuelve el gatito pendiente (si hay) y lo borra, para no guardarlo dos veces. */
export function takePendingCat(): PendingCat | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as PendingCat;
    return typeof p.catId === "string" ? { catId: p.catId, phrase: typeof p.phrase === "string" ? p.phrase : "" } : null;
  } catch {
    return null;
  }
}

/** URL de la imagen de un gatito puntual de cataas, con o sin frase. */
export function catImageUrl(id: string, phrase: string): string {
  const says = phrase ? `/says/${encodeURIComponent(phrase)}` : "";
  return `https://cataas.com/cat/${encodeURIComponent(id)}${says}?width=600&height=600&fit=cover`;
}
