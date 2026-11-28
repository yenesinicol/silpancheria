import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { createContext, useContext, useEffect, useState } from 'react';
import { auth, db, firebaseError, modoRespaldoLocal } from '../firebase';
import { asegurarDocumentoUsuario, cerrarSesion, iniciarSesionGoogle } from '../services/auth';

const AuthContext = createContext(null);

const USUARIO_LOCAL_DEFAULT = {
  uid: 'local-admin',
  email: 'respaldo@elvalle.local',
  displayName: 'Modo Respaldo Local',
};

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(
    modoRespaldoLocal ? USUARIO_LOCAL_DEFAULT : null,
  );
  const [perfil, setPerfil] = useState(
    modoRespaldoLocal ? { nombre: 'Modo Respaldo Local', rol: 'admin' } : null,
  );
  const [cargando, setCargando] = useState(!modoRespaldoLocal);
  const [errorAuth, setErrorAuth] = useState(firebaseError || '');

  useEffect(() => {
    if (modoRespaldoLocal || !auth || !db) {
      setCargando(false);
      return;
    }

    let unsubPerfil = null;
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubPerfil) {
        unsubPerfil();
        unsubPerfil = null;
      }

      if (!user) {
        setUsuario(null);
        setPerfil(null);
        setCargando(false);
        return;
      }

      setUsuario(user);
      try {
        await asegurarDocumentoUsuario(user);
      } catch (err) {
        setErrorAuth(err.message || 'No se pudo verificar el perfil.');
      }

      unsubPerfil = onSnapshot(
        doc(db, 'usuarios', user.uid),
        (snap) => {
          setPerfil(snap.exists() ? snap.data() : { rol: '' });
          setCargando(false);
        },
        (err) => {
          setErrorAuth(err.message);
          setCargando(false);
        },
      );
    });

    return () => {
      unsubAuth();
      if (unsubPerfil) unsubPerfil();
    };
  }, []);

  const login = async () => {
    if (modoRespaldoLocal) {
      setUsuario(USUARIO_LOCAL_DEFAULT);
      setPerfil({ nombre: 'Modo Respaldo Local', rol: 'admin' });
      return;
    }
    setErrorAuth('');
    try {
      await iniciarSesionGoogle();
    } catch (err) {
      setErrorAuth(err.message || 'Error al iniciar sesión con Google.');
    }
  };

  const cambiarRolLocal = (nuevoRol) => {
    if (!modoRespaldoLocal) return;
    setUsuario({ ...USUARIO_LOCAL_DEFAULT, uid: `local-${nuevoRol}` });
    setPerfil({ nombre: 'Modo Respaldo Local', rol: nuevoRol });
  };

  const logout = async () => {
    if (modoRespaldoLocal) {
      setUsuario(null);
      setPerfil(null);
      return;
    }
    await cerrarSesion();
  };

  const rol = perfil?.rol || '';

  return (
    <AuthContext.Provider
      value={{
        usuario,
        perfil,
        rol,
        cargando,
        errorAuth,
        modoRespaldoLocal,
        login,
        logout,
        cambiarRolLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
