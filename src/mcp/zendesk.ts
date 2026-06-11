import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

let cachedClient: Client | null = null;

export const getZendeskMcpClient = async () => {
  if (cachedClient) {
    return cachedClient;
  }

  const port = process.env.PORT || 8080;
  // Connect to our in-process Zendesk MCP server via Streamable HTTP
  const transport = new StreamableHTTPClientTransport(
    new URL(`http://localhost:${port}/mcp/zendesk`)
  );

  const client = new Client({
    name: "incident-bridge-zendesk-client",
    version: "1.0.0",
  }, {
    capabilities: {}
  });

  await client.connect(transport);
  cachedClient = client;
  return client;
};

