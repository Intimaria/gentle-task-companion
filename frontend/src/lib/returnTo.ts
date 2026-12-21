/**
 * Ruta a la que volver después del login. Solo rutas de esta misma app ("/algo"),
 * nunca "//otro-sitio" ni URLs completas: evita usar el login como redirección abierta.
 */
export function safeReturnTo(v: unknown): string {
  if (typeof v !== "string") return "/";
  if (!v.startsWith("/") || v.startsWith("//") || v.includes("\\")) return "/";
  return v;
}
