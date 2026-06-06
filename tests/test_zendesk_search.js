require('dotenv').config();
const { ZENDESK_SUBDOMAIN, ZENDESK_EMAIL, ZENDESK_API_TOKEN } = process.env;
const AUTH = Buffer.from(`${ZENDESK_EMAIL}/token:${ZENDESK_API_TOKEN}`).toString('base64');

async function search() {
  const startTime = new Date(Date.now() - 60 * 60000).toISOString(); // 1 hour ago
  const endTime = new Date().toISOString();
  
  // Try the exact query the app uses
  const query = `type:ticket created>=${startTime} created<=${endTime}`;
  console.log("Query:", query);
  
  const url = new URL(`https://${ZENDESK_SUBDOMAIN}.zendesk.com/api/v2/search.json`);
  url.searchParams.append("query", query);
  
  const res = await fetch(url.toString(), {
    headers: { 'Authorization': `Basic ${AUTH}` }
  });
  
  const data = await res.json();
  console.log(`Found ${data.results ? data.results.length : 0} results.`);
}

search().catch(console.error);
