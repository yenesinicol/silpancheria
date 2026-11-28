import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { createContext, useContext, useEffect, useState } from 'react';
import { auth, db, firebaseConfigValida } from '../firebase';
import { asegurarDocumentoUsuario, cerrarSesion, iniciarSesionGoogle } from '../services/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [errorAuth, setErrorAuth] = useState('');

  useEffect(() => {
    if (!firebaseConfigValida) {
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
    setErrorAuth('');
    try {
      await iniciarSesionGoogle();
    } catch (err) {
      setErrorAuth(err.message || 'Error al iniciar sesión con Google.');
    }
  };

  const logout = async () => {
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
        login,
        logout,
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
