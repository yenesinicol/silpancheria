import {
  ChefHat,
  ClipboardList,
  CupSoda,
  LogOut,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ROLES } from '../utils/estados';
import { EstadoConexion } from './EstadoConexion';

const ENLACES = [
  { to: '/admin', etiqueta: 'Administración', icono: ShieldCheck, roles: ['admin'] },
  { to: '/mesero', etiqueta: 'Mesero / Caja', icono: ClipboardList, roles: ['admin', 'mesero'] },
  { to: '/cocina', etiqueta: 'Cocina', icono: ChefHat, roles: ['admin', 'cocina'] },
  { to: '/barra', etiqueta: 'Barra', icono: CupSoda, roles: ['admin', 'barra'] },
];

export function Layout({ titulo, children, hayCambiosPendientes = false }) {
  const { usuario, perfil, rol, logout } = useAuth();

  const enlacesVisibles = ENLACES.filter((e) => e.roles.includes(rol));

  const manejarLogout = async () => {
    if (hayCambiosPendientes) {
      const ok = window.confirm(
        'Hay cambios pendientes de sincronizar con Firebase. Si cierras sesión sin conexión podrías perderlos. ¿Deseas salir?',
      );
      if (!ok) return;
    }
    await logout();
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-marca">
          <div className="marca-icono">
            <UtensilsCrossed size={20} />
          </div>
          <div>
            <div className="marca-titulo">EL VALLE</div>
            <div className="marca-subtitulo">Silpanchería · Cochabamba</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Navegación principal">
          <span className="nav-etiqueta">Estaciones</span>
          {enlacesVisibles.map((item) => {
            const Icono = item.icono;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `nav-enlace ${isActive ? 'nav-enlace-activo' : ''}`
                }
              >
                <Icono size={18} />
                <span>{item.etiqueta}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-pie">
          <div className="usuario-resumen">
            <div className="usuario-nombre">{perfil?.nombre || usuario?.displayName}</div>
            <div className="usuario-rol">{ROLES[rol]?.etiqueta || 'Sin rol'}</div>
          </div>
          <button type="button" className="btn btn-salir" onClick={manejarLogout}>
            <LogOut size={15} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      <div className="contenido-principal">
        <header className="topbar">
          <div className="topbar-titulo">
            <span className="topbar-negocio">Silpanchería El Valle</span>
            <span className="topbar-sep">/</span>
            <h1>{titulo}</h1>
          </div>
          <EstadoConexion hayCambiosPendientes={hayCambiosPendientes} />
        </header>

        <main className="pagina-cuerpo">{children}</main>
      </div>
    </div>
  );
}
