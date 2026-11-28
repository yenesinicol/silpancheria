export function formatearDuracion(ms) {
  const totalSeg = Math.max(0, Math.floor(ms / 1000));
  const horas = Math.floor(totalSeg / 3600);
  const minutos = Math.floor((totalSeg % 3600) / 60);
  const segundos = totalSeg % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (horas > 0) {
    return `${pad(horas)}:${pad(minutos)}:${pad(segundos)}`;
  }
  return `${pad(minutos)}:${pad(segundos)}`;
}

export function minutosTranscurridos(ms) {
  return Math.max(0, Math.floor(ms / 60000));
}

export function nivelAlertaTiempo(minutos, ambarMin = 10, rojoMin = 15) {
  if (minutos >= rojoMin) return 'rojo';
  if (minutos >= ambarMin) return 'ambar';
  return 'verde';
}
