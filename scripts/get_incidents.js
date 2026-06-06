const admin = require('firebase-admin');
const { readFileSync } = require('fs');
const { join } = require('path');

require('dotenv').config();

const { GCLOUD_PROJECT_ID } = process.env;

const config = JSON.parse(readFileSync(join(process.env.HOME, '.config/gcloud/application_default_credentials.json')));

admin.initializeApp({
  credential: admin.credential.cert(config),
  projectId: GCLOUD_PROJECT_ID
});

const db = admin.firestore();

async function getIncidents() {
  try {
     const snapshot = await db.collection('incidents').get();
     snapshot.docs.forEach(doc => console.log(doc.id));
  } catch (e) { console.error("Error", e); }
}

getIncidents();
