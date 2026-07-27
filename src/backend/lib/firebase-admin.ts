import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import path from 'path';
import config from '../../../firebase-applet-config.json';

let initialized = false;

export function initAdmin() {
  if (initialized) return;

  try {
    const serviceAccountVar = process.env.FIREBASE_SERVICE_ACCOUNT;
    
    if (serviceAccountVar) {
      console.log('[Admin] Initializing with SERVICE_ACCOUNT environment variable');
      const serviceAccount = JSON.parse(serviceAccountVar);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: config.projectId
      });
    } else {
      // Fallback to default/implicit auth (Cloud Run service account)
      console.log('[Admin] Initializing with default application credentials');
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: config.projectId
      });
    }
    
    initialized = true;
    console.log('[Admin] Firebase Admin initialized successfully');
  } catch (error) {
    console.warn('[Admin] Failed to initialize Firebase Admin:', error);
  }
}

// Ensure initialization on module load
initAdmin();

export const auth = admin.auth();

export function getAuth() {
  initAdmin();
  return admin.auth();
}

import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';

export function getFirestore() {
  initAdmin();
  const app = admin.app();
  console.log('[Admin] Returning Firestore instance for:', config.projectId, 'Database ID:', config.firestoreDatabaseId);
  return getAdminFirestore(app, config.firestoreDatabaseId);
}

export const db = getFirestore();

export { admin };
