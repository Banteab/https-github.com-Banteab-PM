import { getFirestore } from './src/backend/lib/firebase-admin.js';

console.log('Env var FIREBASE_SERVICE_ACCOUNT exists?', !!process.env.FIREBASE_SERVICE_ACCOUNT);

async function test() {
  const db = getFirestore();
  let q;
  try {
     q = await db.collection('users').get();
     console.log('Success!', q.size);
  } catch(e) {
     console.error('Error:', e.message);
  }
}
test();
