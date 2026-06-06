export const getDynatraceMcpClient = async () => {
  return {
    callTool: async (args: { name: string; arguments?: any }) => {
      const envUrl = process.env.DYNATRACE_MCP_URL;
      const token = process.env.DYNATRACE_MCP_TOKEN?.trim();

      if (!envUrl || !token) {
        throw new Error("Missing DYNATRACE_MCP_URL or DYNATRACE_MCP_TOKEN environment variables.");
      }

      // Map tool names dynamically if execute_dql_query is called
      let toolName = args.name;
      let toolArgs = args.arguments;
      if (toolName === 'execute_dql_query' || toolName === 'execute-dql') {
        toolName = 'execute-dql';
        if (toolArgs && toolArgs.query && !toolArgs.dqlQueryString) {
          toolArgs = { dqlQueryString: toolArgs.query };
        }
      }

      const payload = {
        jsonrpc: "2.0",
        method: "tools/call",
        params: {
          name: toolName,
          arguments: toolArgs
        },
        id: 1
      };

      const response = await fetch(envUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`Dynatrace MCP Gateway returned HTTP status ${response.status}: ${response.statusText}`);
      }

      const json = (await response.json()) as any;
      if (json.error) {
        throw new Error(`Dynatrace MCP Error: [${json.error.code}] ${json.error.message}`);
      }

      const result = json.result;
      return {
        content: result?.content || [],
        isError: result?.isError || false,
        structuredContent: result?.structuredContent || null
      };
    },
    connect: async () => {},
    close: async () => {}
  } as any;
};

export const executeDqlQuery = async (query: string): Promise<any> => {
  try {
    const client = await getDynatraceMcpClient();
    const response = await client.callTool({
      name: "execute-dql",
      arguments: {
        dqlQueryString: query
      }
    }) as any;

    if (response.isError) {
      throw new Error(`Dynatrace MCP Error: ${response.content?.[0]?.text}`);
    }

    if (response.structuredContent) {
      return response.structuredContent;
    }

    // Fallback: parse the third text content block or any block that seems like JSON records
    const content = response.content as any[];
    if (content && content.length > 0) {
      const recordsText = content.find(c => c.type === 'text' && c.text?.includes('Query result records:'));
      if (recordsText) {
        const jsonStr = recordsText.text.substring(recordsText.text.indexOf('\n') + 1);
        return { records: JSON.parse(jsonStr) };
      }
      
      const text = content[0]?.text;
      if (text) {
        try {
          return JSON.parse(text);
        } catch {
          return text;
        }
      }
    }

    return null;
  } catch (error) {
    console.error("Failed to execute DQL query via MCP:", error);
    throw error;
  }
};
