const WEBHOOK_URL = 'https://incident-bridge-958349543666.us-central1.run.app/dynatrace/problem';

const mockProblem = {
  State: "OPEN",
  ProblemID: `P-${Math.floor(Math.random() * 10000)}`,
  PID: `1000${Math.floor(Math.random() * 100)}`,
  ProblemTitle: "Failure rate increase",
  ImpactedEntity: "transaction-svc",
  ProblemImpact: "SERVICE",
  ProblemSeverity: "ERROR",
  Tags: "environment:production, team:checkout",
  StartTime: new Date(Date.now() - 10 * 60000).toISOString(), // Started 10 mins ago
};

console.log(`Sending mock Dynatrace Problem Webhook: ${mockProblem.ProblemID}`);

fetch(WEBHOOK_URL, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(mockProblem)
})
  .then(async res => {
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP error! status: ${res.status}, body: ${text}`);
    }
    const data = await res.json();
    console.log('Webhook accepted:', data);
  })
  .catch(err => {
    console.error('Failed to send webhook:', err.message);
  });
