/**
 * Configuração Firebase para o Frontend
 * 
 * Arquivo: hosting/src/firebase-config.ts
 */

import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';

const useAnyEmulator = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATOR === 'true';
const useAuthEmulator = useAnyEmulator && import.meta.env.VITE_USE_AUTH_EMULATOR === 'true';
const useFunctionsEmulator = useAnyEmulator && import.meta.env.VITE_USE_FUNCTIONS_EMULATOR !== 'false';
const useFirestoreEmulator = useAnyEmulator && import.meta.env.VITE_USE_FIRESTORE_EMULATOR === 'true';
const useStorageEmulator = useAnyEmulator && import.meta.env.VITE_USE_STORAGE_EMULATOR === 'true';

// Ambiente do app: 'qa' | 'production' (injetado em build via .env.qa / .env.production)
export const appEnvironment: 'qa' | 'production' =
  (import.meta.env.VITE_APP_ENV as 'qa' | 'production') || 'production';

// Configuração do Firebase — valores injetados via variáveis de ambiente por ambiente
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyDUu1RGlGTsSEWk3EhZRXu42ub_wznFE2E',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'integrador-xml.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'integrador-xml',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'integrador-xml.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '83678268456',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:83678268456:web:655490f7b0cbb63201b91d',
};

// Validar configuração
if (!firebaseConfig.projectId) {
  console.error('❌ Firebase projectId não configurado!');
} else {
  console.log(`✅ Firebase inicializado: ${firebaseConfig.projectId} [${appEnvironment.toUpperCase()}]`);
}

// Inicializar Firebase
export const app = initializeApp(firebaseConfig);

// Serviços
export const auth = getAuth(app);
export const firestore = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app, 'us-central1');

// Conectar aos emuladores em desenvolvimento (opcional)
if (useAnyEmulator) {
  console.log('🧪 Configurando emuladores locais...');

  if (useAuthEmulator) {
    try {
      connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
      console.log('✅ Auth emulator conectado');
    } catch (error) {
      console.warn('⚠️ Erro ao conectar Auth emulator:', error instanceof Error ? error.message : String(error));
    }
  }

  if (useFunctionsEmulator) {
    try {
      connectFunctionsEmulator(functions, 'localhost', 5001);
      console.log('✅ Functions emulator conectado');
    } catch (error) {
      console.warn('⚠️ Erro ao conectar Functions emulator:', error instanceof Error ? error.message : String(error));
    }
  }

  if (useFirestoreEmulator) {
    try {
      connectFirestoreEmulator(firestore, 'localhost', 8080);
      console.log('✅ Firestore emulator conectado');
    } catch (error) {
      console.warn('⚠️ Erro ao conectar Firestore emulator:', error instanceof Error ? error.message : String(error));
    }
  }

  if (useStorageEmulator) {
    try {
      connectStorageEmulator(storage, 'localhost', 9199);
      console.log('✅ Storage emulator conectado');
    } catch (error) {
      console.warn('⚠️ Erro ao conectar Storage emulator:', error instanceof Error ? error.message : String(error));
    }
  }
}

export default app;
