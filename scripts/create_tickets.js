require('dotenv').config();

const ZENDESK_SUBDOMAIN = process.env.ZENDESK_SUBDOMAIN?.trim();
const ZENDESK_EMAIL = process.env.ZENDESK_EMAIL?.trim();
const ZENDESK_API_TOKEN = process.env.ZENDESK_API_TOKEN?.trim();

if (!ZENDESK_SUBDOMAIN || !ZENDESK_EMAIL || !ZENDESK_API_TOKEN) {
  console.error('Missing env vars. Check .env for ZENDESK_SUBDOMAIN, ZENDESK_EMAIL, ZENDESK_API_TOKEN');
  process.exit(1);
}

const BASE_URL = `https://${ZENDESK_SUBDOMAIN}.zendesk.com/api/v2`;
const AUTH = Buffer.from(`${ZENDESK_EMAIL}/token:${ZENDESK_API_TOKEN}`).toString('base64');
const HEADERS = {
  Authorization: `Basic ${AUTH}`,
  'Content-Type': 'application/json',
};

// ---
// 5 test tickets — 3 direct match, 1 indirect, 1 unrelated noise
// Tags encode expected correlator result so you know what to assert against
// and make cleanup easy: search tag:incident-test to find and delete them all
// ---
const TICKETS = [
  {
    subject: 'Payment confirmations failing — critical impact to checkout',
    comment: {
      body: [
        "We're seeing a surge in failed payment confirmations starting around 2:45PM UTC.",
        'Our success rate dropped from 97% to around 58% in the last 20 minutes.',
        'The payments appear to be processing on our end — we can see charges going through',
        "on our bank statements — but we're receiving failure responses from your API.",
        'Some customers are being double charged when they retry. Need urgent escalation.',
      ].join(' '),
    },
    requester: { email: 'george_omalley_shopstream@example.com' },
    tags: ['incident-test', 'merchant:shopstream'],
  },
  {
    subject: 'API returning errors but transactions still charging customers',
    comment: {
      body: [
        'Our dev team flagged this about 15 minutes ago — we\'re calling the charge endpoint',
        'and getting back error responses, but our payment processor shows the transactions',
        "are actually going through. We've had 8 customer complaints about double charges",
        'in the last half hour. This is causing real damage. Please advise.',
      ].join(' '),
    },
    requester: { email: 'alex_karev_retail@example.com' },
    tags: ['incident-test', 'merchant:retailflow'],
  },
  {
    subject: 'URGENT — checkout broken, losing sales',
    comment: {
      body: [
        'Everything was working until around 3pm.',
        'Now every payment attempt returns failed.',
        'We are losing sales in real time.',
        'Please tell me there is a known issue and an ETA.',
      ].join(' '),
    },
    requester: { email: 'richard_webber_nexcart@example.com' },
    tags: ['incident-test', 'merchant:nexcart'],
  },
  {
    subject: 'Customers reporting trouble completing purchases',
    comment: {
      body: [
        "We've had a few customers message us saying they're having trouble",
        'checking out on our site this afternoon.',
        "Not sure if it's a Lyra Pay issue or something on our end.",
        'Can you check if there are any known issues currently?',
        'Not sure exactly when it started.',
      ].join(' '),
    },
    requester: { email: 'miranda_bailey_bloom@example.com' },
    tags: ['incident-test', 'merchant:bloom'],
    // Expected: indirect match, confidence ~0.55-0.70, filtered out at 0.75 threshold
  },
  {
    subject: 'Question about webhook signature verification',
    comment: {
      body: [
        "Hi, I'm setting up payment webhooks on our staging environment and the documentation",
        'references a verify_signature helper but I cannot find it in the SDK reference.',
        'Could you point me to the right docs?',
        'Not urgent at all — just want to understand the implementation before we go live next month.',
      ].join(' '),
    },
    requester: { email: 'jackson_avery_devshop@example.com' },
    tags: ['incident-test','merchant:devshop'],
    // Expected: unrelated, confidence < 0.20
  },
];

async function createTicket(ticket) {
  const res = await fetch(`${BASE_URL}/tickets.json`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({ ticket }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HTTP ${res.status}: ${text}`);
  }

  const data = await res.json();
  return data.ticket;
}

async function main() {
  console.log(`\nSeeding test tickets → ${ZENDESK_SUBDOMAIN}.zendesk.com\n`);

  const createdIds = [];

  for (const ticket of TICKETS) {
    try {
      const created = await createTicket(ticket);
     
      console.log(`✓ #${created.id} - ${ticket.subject}`);
      createdIds.push(created.id);
      
      // Wait 2 seconds between creating tickets to avoid any rate limits
      await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (err) {
      console.error(`✗ Failed — ${ticket.subject}`);
      console.error(`  ${err.message}`);
    }

  }

  console.log(`\n--- Summary ---`);
  console.log(`Created: ${createdIds.length}/${TICKETS.length} tickets`);
  console.log(`IDs: ${createdIds.join(', ')}`);
  console.log(`\nTo find all test tickets in Zendesk: search tag:incident-test`);
  console.log(`To delete them: bulk-delete from the Zendesk UI or add a delete script later`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});