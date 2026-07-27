import { admin, getFirestore } from './src/backend/lib/firebase-admin.js';

async function test() {
  try {
    const db = getFirestore();
    const batch = db.batch();
    const workspaceRef = db.collection('workspaces').doc();
    batch.set(workspaceRef, {
      name: 'Test',
      ownerId: 'test1',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    const memberships = await db.collection('workspace_members').where('userId', '==', 'test1').get();
    console.log("Adding workspace ok", memberships.size);
  } catch(e) {
    console.error("Failed:", e);
  }
}
test();
