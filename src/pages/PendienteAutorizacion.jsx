import { Clock, LogOut } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ROLES } from '../utils/estados';

export function PendienteAutorizacion() {
  const { usuario, rol, logout } = useAuth();

  if (!usuario) {
    return <Navigate to="/login" replace />;
  }

  if (rol && ROLES[rol]) {
    return <Navigate to={ROLES[rol].rutaInicio} replace />;
  }

  return (
    <div className="pantalla-centro">
      <div className="tarjeta-login">
        <div className="login-cabecera">
          <div className="marca-icono ambar">
            <Clock size={28} />
          </div>
          <h1>Pendiente de autorización</h1>
          <p>
            Tu cuenta ingresó correctamente, pero un administrador debe asignarte un rol
            (<code>mesero</code>, <code>cocina</code>, <code>barra</code> o{' '}
            <code>admin</code>) en Firestore.
          </p>
        </div>

        <div className="caja-datos">
          <div>
            <strong>Nombre:</strong> {usuario.displayName || '—'}
          </div>
          <div>
            <strong>Correo:</strong> {usuario.email}
          </div>
          <div>
            <strong>UID:</strong> <code>{usuario.uid}</code>
          </div>
        </div>

        <button type="button" className="btn btn-secundario btn-ancho" onClick={logout}>
          <LogOut size={16} />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );
}
