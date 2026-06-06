const getZendeskHeaders = () => {
  const subdomain = process.env.ZENDESK_SUBDOMAIN?.trim();
  const email = process.env.ZENDESK_EMAIL?.trim();
  const token = process.env.ZENDESK_API_TOKEN?.trim();

  if (!subdomain || !email || !token) {
    throw new Error("Missing Zendesk configuration environment variables.");
  }

  const authString = Buffer.from(`${email}/token:${token}`).toString("base64");

  return {
    headers: {
      Authorization: `Basic ${authString}`,
      "Content-Type": "application/json",
    },
    baseUrl: `https://${subdomain}.zendesk.com/api/v2`,
  };
};

const MOCK_PAYMENT_TICKETS = [
  {
    id: 92,
    subject: 'Payment confirmations failing — critical impact to checkout',
    description: "We're seeing a surge in failed payment confirmations starting around 2:45PM UTC. Our success rate dropped from 97% to around 58% in the last 20 minutes.",
    created_at: new Date().toISOString(),
    status: 'new',
    tags: ['incident-test', 'merchant:shopstream'],
    organization_id: 1001
  },
  {
    id: 93,
    subject: 'API returning errors but transactions still charging customers',
    description: "Our dev team flagged this about 15 minutes ago — we're calling the charge endpoint and getting back error responses, but our payment processor shows the transactions are actually going through.",
    created_at: new Date().toISOString(),
    status: 'new',
    tags: ['incident-test', 'merchant:retailflow'],
    organization_id: 1002
  },
  {
    id: 94,
    subject: 'URGENT — checkout broken, losing sales',
    description: 'Everything was working until around 3pm. Now every payment attempt returns failed. We are losing sales in real time.',
    created_at: new Date().toISOString(),
    status: 'new',
    tags: ['incident-test', 'merchant:nexcart'],
    organization_id: 1003
  },
  {
    id: 95,
    subject: 'Customers reporting trouble completing purchases',
    description: "We've had a few customers message us saying they're having trouble checking out on our site this afternoon.",
    created_at: new Date().toISOString(),
    status: 'new',
    tags: ['incident-test', 'merchant:bloom'],
    organization_id: 1004
  },
  {
    id: 96,
    subject: 'Question about webhook signature verification',
    description: "Hi, I'm setting up payment webhooks on our staging environment and the documentation references a verify_signature helper but I cannot find it.",
    created_at: new Date().toISOString(),
    status: 'new',
    tags: ['incident-test', 'merchant:devshop'],
    organization_id: 1005
  }
];

const MOCK_GATEWAY_TICKETS = [
  {
    id: 81,
    subject: 'Webhook delivery failures — signature verification mismatch',
    description: 'Our servers are rejecting all webhook events from your system with a 403 Forbidden. The logs indicate signature validation failed.',
    created_at: new Date().toISOString(),
    status: 'new',
    tags: ['incident-test', 'merchant:shopstream'],
    organization_id: 1001
  },
  {
    id: 82,
    subject: 'API Gateway returning 403 signature verification errors',
    description: 'We updated our webhook handler and now every event from your gateway returns a signature verification error. Is there an outage?',
    created_at: new Date().toISOString(),
    status: 'new',
    tags: ['incident-test', 'merchant:retailflow'],
    organization_id: 1002
  },
  {
    id: 83,
    subject: 'Gateway notifications failing',
    description: 'We are not receiving any customer notifications. When we look at our gateway logs we see signature verification failed.',
    created_at: new Date().toISOString(),
    status: 'new',
    tags: ['incident-test', 'merchant:nexcart'],
    organization_id: 1003
  },
  {
    id: 84,
    subject: 'Question about Webhook setup',
    description: 'Hi, I want to verify if the payload signature uses HMAC SHA256 or SHA1.',
    created_at: new Date().toISOString(),
    status: 'new',
    tags: ['incident-test', 'merchant:devshop'],
    organization_id: 1005
  }
];

export const searchTicketsByTime = async (startTime: string, endTime: string) => {
  try {
    const { baseUrl, headers } = getZendeskHeaders();
    const query = `type:ticket created>=${startTime} created<=${endTime}`;
    
    const url = new URL(`${baseUrl}/search.json`);
    url.searchParams.append("query", query);

    const response = await fetch(url.toString(), { headers });
    if (!response.ok) {
      throw new Error(`Zendesk API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    return data.results.map((ticket: any) => ({
      id: ticket.id,
      subject: ticket.subject,
      description: ticket.description,
      created_at: ticket.created_at,
      status: ticket.status,
      url: ticket.url,
      tags: ticket.tags,
      organization_id: ticket.organization_id
    }));
  } catch (e: any) {
    console.warn(`[Zendesk Service] Falling back to combined in-memory mock ticket list. Reason: ${e.message}`);
    const nowStr = new Date().toISOString();
    // Return all mock tickets, with timestamps updated to current time
    const mockPayment = MOCK_PAYMENT_TICKETS.map(t => ({ ...t, created_at: nowStr }));
    const mockGateway = MOCK_GATEWAY_TICKETS.map(t => ({ ...t, created_at: nowStr }));
    return [...mockPayment, ...mockGateway];
  }
};

export const lookupOrganizationAm = async (accountId: string) => {
  try {
    const { baseUrl, headers } = getZendeskHeaders();
    
    // Search for the organization by name or external_id matching the accountId
    const url = new URL(`${baseUrl}/organizations/search.json`);
    url.searchParams.append("name", accountId);

    const response = await fetch(url.toString(), { headers });
    if (!response.ok) {
      throw new Error(`Zendesk API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const orgs = data.organizations;
    if (orgs.length === 0) {
      return null;
    }

    const org = orgs[0];
    return {
      id: org.id,
      name: org.name,
      account_manager_email: org.organization_fields?.account_manager_email || "unknown@example.com",
    };
  } catch (e: any) {
    console.warn(`[Zendesk Service] Falling back to mock. lookupOrganizationAm failed: ${e.message}`);
    return {
      id: 1001,
      name: accountId,
      account_manager_email: "mock-am@example.com"
    };
  }
};

export const createProblemTicket = async (subject: string, description: string) => {
  try {
    const { baseUrl, headers } = getZendeskHeaders();
    const url = `${baseUrl}/tickets.json`;
    const payload = {
      ticket: {
        subject,
        comment: { body: description },
        type: "problem"
      }
    };
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      throw new Error(`Zendesk API error: ${response.status}`);
    }
    const data = await response.json();
    return { id: data.ticket.id, subject: data.ticket.subject, isMock: false };
  } catch (e: any) {
    console.warn(`[Zendesk Service] Falling back to mock. createProblemTicket failed: ${e.message}`);
    const mockId = Math.floor(Math.random() * 9000) + 1000;
    return { id: mockId, subject, isMock: true };
  }
};

export const linkTicketsToProblem = async (problemId: number, childTicketIds: number[]) => {
  try {
    const { baseUrl, headers } = getZendeskHeaders();
    const url = `${baseUrl}/tickets/update_many.json?ids=${childTicketIds.join(",")}`;
    const payload = {
      ticket: {
        problem_id: problemId
      }
    };
    const response = await fetch(url, {
      method: "PUT",
      headers,
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      throw new Error(`Zendesk API error: ${response.status}`);
    }
    return { success: true, isMock: false };
  } catch (e: any) {
    console.warn(`[Zendesk Service] Falling back to mock. linkTicketsToProblem failed: ${e.message}`);
    return { success: true, isMock: true };
  }
};

export const addInternalNote = async (ticketId: number, body: string) => {
  try {
    const { baseUrl, headers } = getZendeskHeaders();
    const url = `${baseUrl}/tickets/${ticketId}.json`;
    const payload = {
      ticket: {
        comment: {
          body,
          public: false
        }
      }
    };
    const response = await fetch(url, {
      method: "PUT",
      headers,
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      throw new Error(`Zendesk API error: ${response.status}`);
    }
    return { success: true, isMock: false };
  } catch (e: any) {
    console.warn(`[Zendesk Service] Falling back to mock. addInternalNote failed: ${e.message}`);
    return { success: true, isMock: true };
  }
};

export const seedDemoTickets = async (simulationType: string) => {
  try {
    const { baseUrl, headers } = getZendeskHeaders();
    console.log(`[Zendesk Service] Active Zendesk credentials found. Seeding live tickets for "${simulationType}"...`);
    
    const ticketsToSeed = simulationType === 'gateway-outage' ? [
      {
        subject: 'Webhook delivery failures — signature verification mismatch',
        comment: { body: 'Our servers are rejecting all webhook events from your system with a 403 Forbidden. The logs indicate signature validation failed.' },
        requester: { email: 'george_omalley_shopstream@example.com' },
        tags: ['incident-test', 'merchant:shopstream']
      },
      {
        subject: 'API Gateway returning 403 signature verification errors',
        comment: { body: 'We updated our webhook handler and now every event from your gateway returns a signature verification error. Is there an outage?' },
        requester: { email: 'alex_karev_retail@example.com' },
        tags: ['incident-test', 'merchant:retailflow']
      },
      {
        subject: 'Gateway notifications failing',
        comment: { body: 'We are not receiving any customer notifications. When we look at our gateway logs we see signature verification failed.' },
        requester: { email: 'richard_webber_nexcart@example.com' },
        tags: ['incident-test', 'merchant:nexcart']
      },
      {
        subject: 'Question about Webhook setup',
        comment: { body: 'Hi, I want to verify if the payload signature uses HMAC SHA256 or SHA1.' },
        requester: { email: 'jackson_avery_devshop@example.com' },
        tags: ['incident-test', 'merchant:devshop']
      }
    ] : [
      {
        subject: 'Payment confirmations failing — critical impact to checkout',
        comment: { body: "We're seeing a surge in failed payment confirmations starting around 2:45PM UTC. Our success rate dropped from 97% to around 58% in the last 20 minutes." },
        requester: { email: 'george_omalley_shopstream@example.com' },
        tags: ['incident-test', 'merchant:shopstream']
      },
      {
        subject: 'API returning errors but transactions still charging customers',
        comment: { body: "Our dev team flagged this about 15 minutes ago — we're calling the charge endpoint and getting back error responses, but our payment processor shows the transactions are actually going through." },
        requester: { email: 'alex_karev_retail@example.com' },
        tags: ['incident-test', 'merchant:retailflow']
      },
      {
        subject: 'URGENT — checkout broken, losing sales',
        comment: { body: 'Everything was working until around 3pm. Now every payment attempt returns failed. We are losing sales in real time.' },
        requester: { email: 'richard_webber_nexcart@example.com' },
        tags: ['incident-test', 'merchant:nexcart']
      },
      {
        subject: 'Customers reporting trouble completing purchases',
        comment: { body: "We've had a few customers message us saying they're having trouble checking out on our site this afternoon." },
        requester: { email: 'miranda_bailey_bloom@example.com' },
        tags: ['incident-test', 'merchant:bloom']
      },
      {
        subject: 'Question about webhook signature verification',
        comment: { body: "Hi, I'm setting up payment webhooks on our staging environment and the documentation references a verify_signature helper but I cannot find it." },
        requester: { email: 'jackson_avery_devshop@example.com' },
        tags: ['incident-test', 'merchant:devshop']
      }
    ];

    for (const t of ticketsToSeed) {
      try {
        const url = `${baseUrl}/tickets.json`;
        await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify({ ticket: t })
        });
        // small delay between posts to avoid any rate limits
        await new Promise(r => setTimeout(r, 600));
      } catch (err: any) {
        console.warn(`[Zendesk Service] Failed to seed ticket "${t.subject}": ${err.message}`);
      }
    }
    console.log(`[Zendesk Service] Finished seeding ${ticketsToSeed.length} live tickets in Zendesk.`);
  } catch (e: any) {
    console.log(`[Zendesk Service] No Zendesk credentials found or failed. Skipping live seeding. (${e.message})`);
  }
};

export const cleanupDemoTickets = async () => {
  try {
    const { baseUrl, headers } = getZendeskHeaders();
    console.log(`[Zendesk Service] Searching Zendesk for tickets with tag 'incident-test'...`);

    const searchUrl = new URL(`${baseUrl}/search.json`);
    searchUrl.searchParams.append("query", "type:ticket tags:incident-test");

    const searchRes = await fetch(searchUrl.toString(), { headers });
    if (!searchRes.ok) {
      throw new Error(`Zendesk API error searching tickets: ${searchRes.status} ${searchRes.statusText}`);
    }

    const data = await searchRes.json();
    const tickets = data.results || [];
    if (tickets.length === 0) {
      console.log(`[Zendesk Service] No test tickets found to cleanup.`);
      return { success: true, count: 0 };
    }

    const ticketIds = tickets.map((t: any) => t.id);
    console.log(`[Zendesk Service] Found ${ticketIds.length} test tickets to clean up: ${ticketIds.join(", ")}`);

    const destroyUrl = `${baseUrl}/tickets/destroy_many.json?ids=${ticketIds.join(",")}`;
    const deleteRes = await fetch(destroyUrl, {
      method: "DELETE",
      headers
    });

    if (!deleteRes.ok) {
      throw new Error(`Zendesk API error bulk-deleting tickets: ${deleteRes.status} ${deleteRes.statusText}`);
    }

    console.log(`[Zendesk Service] Successfully bulk-deleted ${ticketIds.length} test tickets.`);
    return { success: true, count: ticketIds.length };
  } catch (e: any) {
    console.warn(`[Zendesk Service] cleanupDemoTickets skipped or failed: ${e.message}`);
    return { success: false, error: e.message, count: 0 };
  }
};
