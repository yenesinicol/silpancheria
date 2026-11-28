import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ROLES } from '../utils/estados';

export function ProtectedRoute({ rolesPermitidos, children }) {
  const { usuario, rol, cargando } = useAuth();

  if (cargando) {
    return (
      <div className="pantalla-centro">
        <p className="texto-suave">Cargando sesión...</p>
      </div>
    );
  }

  if (!usuario) {
    return <Navigate to="/login" replace />;
  }

  if (!rol || !ROLES[rol]) {
    return <Navigate to="/pendiente" replace />;
  }

  if (rolesPermitidos && !rolesPermitidos.includes(rol) && rol !== 'admin') {
    return <Navigate to={ROLES[rol].rutaInicio} replace />;
  }

  return children;
}
