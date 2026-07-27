import { getFirestore } from './src/backend/lib/firebase-admin.js';
async function test() {
  const db = getFirestore();
  const snap = await db.collection('users').limit(1).get();
  console.log("Success! Found docs:", snap.size);
}
test().catch(console.error);
