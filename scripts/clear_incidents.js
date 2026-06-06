const { execSync } = require('child_process');

require('dotenv').config();

const { GCLOUD_PROJECT_ID } = process.env;

async function clear() {
  try {
    console.log("Getting token...");
    const token = execSync('gcloud auth print-access-token').toString().trim();
    console.log("Fetching incidents...");
    const res = await fetch('https://firestore.googleapis.com/v1/projects/${GCLOUD_PROJECT_ID}/databases/(default)/documents/incidents', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    
    if (data.documents && data.documents.length > 0) {
      console.log(`Found ${data.documents.length} incidents to delete.`);
      for (const doc of data.documents) {
         console.log('Deleting', doc.name);
         await fetch(`https://firestore.googleapis.com/v1/${doc.name}`, {
           method: 'DELETE',
           headers: { 'Authorization': `Bearer ${token}` }
         });
      }
      console.log("Done deleting.");
    } else {
      console.log("No incidents found.");
    }
  } catch (e) {
    console.error("Error:", e);
  }
}

clear();
