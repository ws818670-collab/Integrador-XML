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

// Configuração do Firebase
// Em produção, usa valores hardcoded. Em dev, tenta env vars primeiro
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
  console.log('✅ Firebase inicializado:', firebaseConfig.projectId);
}

// Inicializar Firebase
export const app = initializeApp(firebaseConfig);

// Serviços
export const auth = getAuth(app);
export const firestore = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app, 'us-central1');

// Conectar aos emuladores em desenvolvimento (opcional)
// Descomente se estiver rodando: firebase emulators:start
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATOR === 'true') {
  try {
    console.log('🧪 Conectando aos emuladores locais...');
    connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
    connectFunctionsEmulator(functions, 'localhost', 5001);
    connectFirestoreEmulator(firestore, 'localhost', 8080);
    connectStorageEmulator(storage, 'localhost', 9199);
    console.log('✅ Emuladores conectados com sucesso');
  } catch (error) {
    console.warn('⚠️ Erro ao conectar aos emuladores:', error instanceof Error ? error.message : String(error));
  }
}

export default app;
