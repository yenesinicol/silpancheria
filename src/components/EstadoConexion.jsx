import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { useConexion } from '../hooks/useConexion';

export function EstadoConexion({ hayCambiosPendientes = false }) {
  const { enLinea, estado } = useConexion(hayCambiosPendientes);

  const clase = !enLinea
    ? 'estado-badge estado-offline'
    : hayCambiosPendientes
      ? 'estado-badge estado-pendiente'
      : 'estado-badge estado-ok';

  return (
    <div className="estado-conexion-wrap">
      <span className={clase} title={estado}>
        {!enLinea ? (
          <CloudOff size={15} />
        ) : hayCambiosPendientes ? (
          <RefreshCw size={15} className="spin" />
        ) : (
          <Cloud size={15} />
        )}
        <span>{estado}</span>
      </span>
      {!enLinea && (
        <span className="aviso-offline-inline">
          Sin internet: los equipos no se ven entre sí hasta reconectar.
        </span>
      )}
    </div>
  );
}
