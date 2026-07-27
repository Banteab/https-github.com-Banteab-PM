import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Use initializeFirestore with long-polling to avoid WebSocket issues in container/proxy environments
export const db = initializeFirestore(app, {
  experimentalAutoDetectLongPolling: true
}, firebaseConfig.firestoreDatabaseId);

// CRITICAL CONSTRAINT: Validate connection on boot
export async function testConnection() {
  try {
    // Small delay to let network initialize in some environments
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Attempt forced server fetch with timeout
    const testDoc = doc(db, 'system_health', 'connection_test');
    
    // Add an explicit timeout to the promise
    const fetchPromise = getDocFromServer(testDoc);
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Firebase connection timeout')), 8000)
    );
    
    await Promise.race([fetchPromise, timeoutPromise]);
    console.log("Firebase Connection Verified");
    return true;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('permission-denied') || error.message.includes('not-found'))) {
        // This is fine, it means we connected but rules blocked us or doc missing
        console.log("Firebase Connected (Verified via status code)");
        return true;
    } else if (error instanceof Error && (error.message.includes('offline') || error.message.includes('network'))) {
      console.error("Firebase Connection Error: The client is offline or cannot reach the server. Please check your config and Internet connection.");
      return false;
    } else {
      console.warn("Firebase Connection Warning:", error);
      return false;
    }
  }
}

// Start verification
testConnection();
