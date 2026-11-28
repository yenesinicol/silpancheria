import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AvisoActualizacion } from './components/AvisoActualizacion';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './hooks/useAuth';
import { DatosProvider } from './hooks/useDatosNegocio';
import { Admin } from './pages/Admin';
import { Barra } from './pages/Barra';
import { Cocina } from './pages/Cocina';
import { Login } from './pages/Login';
import { Mesero } from './pages/Mesero';
import { PendienteAutorizacion } from './pages/PendienteAutorizacion';

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <DatosProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/pendiente" element={<PendienteAutorizacion />} />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute rolesPermitidos={['admin']}>
                    <Admin />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/mesero"
                element={
                  <ProtectedRoute rolesPermitidos={['mesero', 'admin']}>
                    <Mesero />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/cocina"
                element={
                  <ProtectedRoute rolesPermitidos={['cocina', 'admin']}>
                    <Cocina />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/barra"
                element={
                  <ProtectedRoute rolesPermitidos={['barra', 'admin']}>
                    <Barra />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
            <AvisoActualizacion />
          </BrowserRouter>
        </DatosProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
