const admin = require('firebase-admin');
const { DefaultAzureCredential } = require('google-auth-library');

require('dotenv').config();

const { GCLOUD_PROJECT_ID } = process.env;

admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: GCLOUD_PROJECT_ID
});
const db = admin.firestore();

async function deleteEvaluatingIncidents() {
  const snapshot = await db.collection('incidents').where('state', '==', 'EVALUATING').get();
  if (snapshot.empty) {
    console.log('No evaluating incidents found.');
    return;
  }
  const batch = db.batch();
  snapshot.docs.forEach(doc => {
    batch.delete(doc.ref);
    console.log(`Deleting incident: ${doc.id}`);
  });
  await batch.commit();
  console.log('Done.');
}
deleteEvaluatingIncidents().catch(console.error);
