import { signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';

export async function iniciarSesionGoogle() {
  const cred = await signInWithPopup(auth, googleProvider);
  await asegurarDocumentoUsuario(cred.user);
  return cred.user;
}

export async function cerrarSesion() {
  await signOut(auth);
}

/**
 * Crea el documento usuarios/{uid} con rol vacío si no existe todavía.
 * Nunca asigna ni modifica roles desde el cliente.
 */
export async function asegurarDocumentoUsuario(user) {
  if (!user) return null;
  const ref = doc(db, 'usuarios', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      email: user.email || '',
      nombre: user.displayName || user.email || 'Usuario',
      rol: '',
      creadoEn: serverTimestamp(),
    });
    return { email: user.email || '', nombre: user.displayName || 'Usuario', rol: '' };
  }
  return snap.data();
}
