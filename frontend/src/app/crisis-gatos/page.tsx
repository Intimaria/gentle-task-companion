'use client'
// Página de prueba: la pantalla de crisis con gatitos de cataas en lugar de la meditación.
// Sin links desde la app; se llega solo con la URL.
import React from "react";
import CrisisView from "../../components/CrisisView";

export default function CrisisCatsPage() {
  return <CrisisView comfort="cats" />;
}
