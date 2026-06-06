import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";

export const getZendeskMcpClient = async () => {
  const port = process.env.PORT || 8080;
  // Connect to our in-process Zendesk MCP server via local HTTP/SSE
  const transport = new SSEClientTransport(
    new URL(`http://localhost:${port}/mcp/zendesk/sse`)
  );

  const client = new Client({
    name: "incident-bridge-zendesk-client",
    version: "1.0.0",
  }, {
    capabilities: {}
  });

  await client.connect(transport);
  return client;
};
