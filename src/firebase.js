import { getAI, GoogleAIBackend } from 'firebase/ai';
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const limpiarEnv = (val) =>
  String(val || '')
    .trim()
    .replace(/^["']|["']$/g, '');

const firebaseConfig = {
  apiKey: limpiarEnv(import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: limpiarEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: limpiarEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: limpiarEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: limpiarEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: limpiarEnv(import.meta.env.VITE_FIREBASE_APP_ID),
};

export const firebaseConfigValida = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !String(firebaseConfig.projectId).includes('[TU_PROJECT_ID]') &&
    !String(firebaseConfig.apiKey).startsWith('REEMPLAZAR'),
);

let app = null;
let auth = null;
let googleProvider = null;
let db = null;
let appCheck = null;
let ai = null;
let firebaseError = '';
let modoRespaldoLocal = !firebaseConfigValida;

if (firebaseConfigValida) {
  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });

    try {
      const debugToken = limpiarEnv(import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN);
      const recaptchaSiteKey = limpiarEnv(import.meta.env.VITE_FIREBASE_RECAPTCHA_SITE_KEY);

      if (typeof window !== 'undefined') {
        if (debugToken) {
          self.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken === 'true' ? true : debugToken;
        }
        if (
          recaptchaSiteKey &&
          !String(recaptchaSiteKey).startsWith('REEMPLAZAR')
        ) {
          appCheck = initializeAppCheck(app, {
            provider: new ReCaptchaV3Provider(recaptchaSiteKey),
            isTokenAutoRefreshEnabled: true,
          });
        }
      }
    } catch {
      appCheck = null;
    }

    try {
      ai = getAI(app, { backend: new GoogleAIBackend() });
    } catch {
      ai = null;
    }
  } catch (err) {
    firebaseError = err?.message || 'Error al inicializar Firebase.';
    modoRespaldoLocal = true;
    app = null;
    auth = null;
    googleProvider = null;
    db = null;
    appCheck = null;
    ai = null;
  }
}

export {
  ai,
  app,
  appCheck,
  auth,
  db,
  firebaseError,
  googleProvider,
  modoRespaldoLocal,
};
