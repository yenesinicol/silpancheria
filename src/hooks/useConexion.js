import { useEffect, useState } from 'react';

export function useConexion(hayCambiosPendientes = false) {
  const [enLinea, setEnLinea] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setEnLinea(true);
    const onOffline = () => setEnLinea(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  let estado = 'Sincronizado';
  if (!enLinea) {
    estado = 'Sin conexión';
  } else if (hayCambiosPendientes) {
    estado = 'Pendiente de sincronizar';
  }

  return { enLinea, estado };
}
