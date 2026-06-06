import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { searchTicketsByTime, lookupOrganizationAm } from "../services/zendesk";
import { Request, Response } from "express";

export const setupZendeskMcpServer = () => {
  const server = new Server(
    {
      name: "incident-bridge-zendesk-mcp",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: "search_tickets_by_time",
          description: "Finds customer tickets created during a specific time window.",
          inputSchema: {
            type: "object",
            properties: {
              start_time: {
                type: "string",
                description: "ISO 8601 start time",
              },
              end_time: {
                type: "string",
                description: "ISO 8601 end time",
              },
            },
            required: ["start_time", "end_time"],
          },
        },
        {
          name: "lookup_organization_am",
          description: "Looks up Zendesk Organization details to find the Account Manager.",
          inputSchema: {
            type: "object",
            properties: {
              account_id: {
                type: "string",
                description: "The account/organization name or ID to look up",
              },
            },
            required: ["account_id"],
          },
        },
      ],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name === "search_tickets_by_time") {
      const { start_time, end_time } = request.params.arguments as any;
      try {
        const tickets = await searchTicketsByTime(start_time, end_time);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(tickets, null, 2),
            },
          ],
        };
      } catch (error: any) {
        return {
          isError: true,
          content: [{ type: "text", text: `Error searching tickets: ${error.message}` }],
        };
      }
    }

    if (request.params.name === "lookup_organization_am") {
      const { account_id } = request.params.arguments as any;
      try {
        const orgInfo = await lookupOrganizationAm(account_id);
        if (!orgInfo) {
          return {
            content: [{ type: "text", text: `No organization found for account_id: ${account_id}` }],
          };
        }
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(orgInfo, null, 2),
            },
          ],
        };
      } catch (error: any) {
        return {
          isError: true,
          content: [{ type: "text", text: `Error looking up organization: ${error.message}` }],
        };
      }
    }

    throw new Error(`Tool not found: ${request.params.name}`);
  });

  return server;
};

// Global transport reference to handle incoming messages
const transports = new Map<string, SSEServerTransport>();

export const handleMcpSse = async (req: Request, res: Response) => {
  const server = setupZendeskMcpServer();
  const transport = new SSEServerTransport("/mcp/zendesk/messages", res);
  transports.set(transport.sessionId, transport);
  console.log(`[MCP SSE] Connected session: ${transport.sessionId}`);
  await server.connect(transport);
};

export const handleMcpMessage = async (req: Request, res: Response) => {
  const sessionId = req.query.sessionId as string;
  console.log(`[MCP POST] Received message for session: ${sessionId}, query:`, req.query);
  const transport = transports.get(sessionId);
  if (transport) {
    await transport.handlePostMessage(req, res);
  } else {
    console.error(`[MCP POST] SSE connection not established for session: ${sessionId}`);
    res.status(400).send("SSE connection not established");
  }
};
