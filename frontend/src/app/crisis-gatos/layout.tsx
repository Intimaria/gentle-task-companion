import type { Metadata } from "next";

// Página de prueba: que no aparezca en buscadores.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function CrisisCatsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
