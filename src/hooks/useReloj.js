import { useEffect, useState } from 'react';

const oyentes = new Set();
let intervalo = null;
let ahoraGlobal = Date.now();

function iniciarReloj() {
  if (intervalo) return;
  intervalo = setInterval(() => {
    ahoraGlobal = Date.now();
    oyentes.forEach((cb) => cb(ahoraGlobal));
  }, 1000);
}

function detenerSiSinOyentes() {
  if (oyentes.size === 0 && intervalo) {
    clearInterval(intervalo);
    intervalo = null;
  }
}

/**
 * Único reloj compartido que emite el timestamp actual cada segundo.
 * No realiza escrituras en Firestore.
 */
export function useReloj() {
  const [ahora, setAhora] = useState(ahoraGlobal);

  useEffect(() => {
    oyentes.add(setAhora);
    iniciarReloj();
    return () => {
      oyentes.delete(setAhora);
      detenerSiSinOyentes();
    };
  }, []);

  return ahora;
}
