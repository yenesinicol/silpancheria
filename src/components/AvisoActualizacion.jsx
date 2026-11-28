import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export function AvisoActualizacion() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className="pwa-toast" role="status">
      <div className="pwa-toast-texto">
        <strong>Nueva versión disponible</strong>
        <span>Actualiza para aplicar las últimas mejoras.</span>
      </div>
      <div className="pwa-toast-acciones">
        <button
          type="button"
          className="btn btn-primario btn-sm"
          onClick={() => updateServiceWorker(true)}
        >
          <RefreshCw size={14} />
          Actualizar
        </button>
        <button
          type="button"
          className="btn-icono"
          onClick={() => setNeedRefresh(false)}
          aria-label="Cerrar aviso"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
