import { LogIn, UtensilsCrossed } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { firebaseConfigValida } from '../firebase';
import { useAuth } from '../hooks/useAuth';
import { ROLES } from '../utils/estados';

export function Login() {
  const { usuario, rol, cargando, errorAuth, login } = useAuth();

  if (!cargando && usuario) {
    if (rol && ROLES[rol]) {
      return <Navigate to={ROLES[rol].rutaInicio} replace />;
    }
    return <Navigate to="/pendiente" replace />;
  }

  return (
    <div className="pantalla-centro">
      <div className="tarjeta-login">
        <div className="login-cabecera">
          <div className="marca-icono grande">
            <UtensilsCrossed size={28} />
          </div>
          <h1>Silpanchería El Valle</h1>
          <p>Sistema de pedidos, cocina, barra, inventario y costos en tiempo real.</p>
        </div>

        {!firebaseConfigValida && (
          <div className="alerta-ambar" role="alert">
            <strong>Falta configurar Firebase:</strong> completa las variables{' '}
            <code>VITE_FIREBASE_*</code> en <code>.env.local</code> con tu proyecto de
            Firebase antes de iniciar sesión.
          </div>
        )}

        {errorAuth && (
          <div className="alerta-roja" role="alert">
            {errorAuth}
          </div>
        )}

        <button
          type="button"
          className="btn btn-primario btn-ancho"
          onClick={login}
          disabled={!firebaseConfigValida || cargando}
        >
          <LogIn size={18} />
          <span>Iniciar sesión con Google</span>
        </button>

        <p className="texto-nota">
          La primera visita e inicio de sesión requieren conexión a internet. Una vez
          autorizado tu rol, la aplicación funciona también sin conexión.
        </p>
      </div>
    </div>
  );
}
