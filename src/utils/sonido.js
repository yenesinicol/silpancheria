let audioCtx = null;

/**
 * Reproduce un aviso sonoro corto usando Web Audio API (sin recursos externos).
 */
export function reproducirAvisoNuevoPedido() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const ahora = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ahora);
    osc.frequency.setValueAtTime(880, ahora + 0.12);

    gain.gain.setValueAtTime(0.15, ahora);
    gain.gain.exponentialRampToValueAtTime(0.001, ahora + 0.35);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(ahora);
    osc.stop(ahora + 0.36);
  } catch {
    // Silencioso si el navegador bloquea reproducción automática sin interacción
  }
}
