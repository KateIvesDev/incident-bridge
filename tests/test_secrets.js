const { SecretManagerServiceClient } = require('@google-cloud/secret-manager');
const client = new SecretManagerServiceClient();
require('dotenv').config();

const { GCLOUD_PROJECT_ID } = process.env;

async function test() {
  const [email] = await client.accessSecretVersion({ name: `projects/${GCLOUD_PROJECT_ID}/secrets/ZENDESK_EMAIL/versions/latest` });
  const [token] = await client.accessSecretVersion({ name: `projects/${GCLOUD_PROJECT_ID}/secrets/ZENDESK_API_TOKEN/versions/latest` });
  const [sub] = await client.accessSecretVersion({ name: `projects/${GCLOUD_PROJECT_ID}/secrets/ZENDESK_SUBDOMAIN/versions/latest` });
  
  const emailStr = email.payload.data.toString();
  const tokenStr = token.payload.data.toString();
  const subStr = sub.payload.data.toString();
  
  console.log("Email:", JSON.stringify(emailStr));
  console.log("Token:", JSON.stringify(tokenStr));
  console.log("Sub:", JSON.stringify(subStr));
  
  const auth = Buffer.from(`${emailStr}/token:${tokenStr}`).toString('base64');
  console.log("Auth:", auth);
  
  const res = await fetch(`https://${subStr}.zendesk.com/api/v2/search.json?query=type:ticket`, {
    headers: { 'Authorization': `Basic ${auth}` }
  });
  
  console.log("Status:", res.status, res.statusText);
  const data = await res.text();
  console.log("Data snippet:", data.substring(0, 100));
}
test().catch(console.error);
