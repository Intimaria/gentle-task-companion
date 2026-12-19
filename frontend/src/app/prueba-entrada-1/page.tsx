'use client'
// Prueba: pantalla de bienvenida con "Ingresar" y "Entrar sin cuenta".
import React from "react";
import HomeView from "../../components/HomeView";

export default function GuestChoicePage() {
  return <HomeView entry="guestChoice" />;
}
