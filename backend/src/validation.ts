// Límites de entrada de la API, en un solo lugar.
// Sin ellos, cada escritura podía guardar hasta 400 KB por ítem en DynamoDB (el máximo de un
// ítem) y cada pedido podía traer hasta 10 MB (el máximo de API Gateway): costo sin techo.

/** Tamaño máximo del cuerpo de cualquier pedido. Ninguna ruta legítima necesita más. */
export const MAX_BODY_BYTES = 16 * 1024;

export const LIMITS = {
  catPhrase: 60,
  taskText: 200,
  gratitudeText: 500,
  moodNote: 500,
  contactName: 100,
  contactPhone: 32,
  mediaName: 100,
  timestamp: 40,
  id: 64,
} as const;

/** Los seis ánimos del selector (frontend/src/lib/moods.ts). */
export const MOODS = ["happy", "neutral", "sad", "tired", "angry", "overwhelmed"] as const;

export const MEDIA_CONTENT_TYPES = new Set([
  "audio/mpeg",
  "audio/mp4",
  "audio/aac",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
]);

/** Texto obligatorio, recortado, de 1 a `max` caracteres. Devuelve null si no cumple. */
export function requiredText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length >= 1 && t.length <= max ? t : null;
}

/** Texto opcional: undefined si no viene; null si viene y no cumple. */
export function optionalText(v: unknown, max: number): string | undefined | null {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length <= max ? t : null;
}

export function isMood(v: unknown): v is (typeof MOODS)[number] {
  return typeof v === "string" && (MOODS as readonly string[]).includes(v);
}

/** Etiqueta de idioma corta: "es", "en", "es-AR", "en-US". */
export function isLocale(v: unknown): v is string {
  return typeof v === "string" && /^[a-z]{2}(-[A-Z]{2})?$/.test(v);
}

/** Teléfono para WhatsApp/SMS: dígitos, espacios y + ( ) - . */
export function isPhone(v: unknown): v is string {
  return typeof v === "string" && /^\+?[0-9\s().-]{3,32}$/.test(v.trim());
}

/** Timestamp ISO usado como clave (ánimos, gratitudes). */
export function isTimestamp(v: unknown): v is string {
  return typeof v === "string" && v.length <= LIMITS.timestamp && /^[0-9T:.\-Z+]+$/.test(v);
}

/** Id de un gatito de cataas.com (alfanumérico, por ejemplo "MXKi9Rdi8SAuFq8k"). */
export function isCataasId(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9]{8,32}$/.test(v);
}

/** Identificador en la URL o en el cuerpo (ULID u otros ids cortos). */
export function isId(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);
}
