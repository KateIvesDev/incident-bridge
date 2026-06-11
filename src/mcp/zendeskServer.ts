import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import crypto from "crypto";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { searchTicketsByTime, lookupOrganization } from "../services/zendesk";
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
          name: "lookup_organization",
          description: "Looks up Zendesk Organization details.",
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

    if (request.params.name === "lookup_organization") {
      const { account_id } = request.params.arguments as any;
      try {
        const orgInfo = await lookupOrganization(account_id);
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

// Global singletons for server and transport
let mcpServerInstance: Server | null = null;
let mcpTransportInstance: StreamableHTTPServerTransport | null = null;

export const getZendeskMcpServerAndTransport = async () => {
  if (mcpServerInstance && mcpTransportInstance) {
    return { server: mcpServerInstance, transport: mcpTransportInstance };
  }

  const server = setupZendeskMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
  });

  await server.connect(transport);
  mcpServerInstance = server;
  mcpTransportInstance = transport;

  return { server, transport };
};

export const handleMcpRequest = async (req: Request, res: Response) => {
  const { transport } = await getZendeskMcpServerAndTransport();
  await transport.handleRequest(req, res, req.body);
};

