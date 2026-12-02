
const fs = require('fs');
const path = require('path');

const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

async function main() {
 const configPath = path.resolve(__dirname, '..', '..', '.mcp.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

  const server = config.mcpServers?.['delhivery-one'];

  if (!server) {
    throw new Error('Delhivery MCP configuration not found.');
  }

  const env = {
    ...process.env,
    ...server.env,
  };

  const required = [
    'D1_CLIENT_ID',
    'D1_CLIENT_SECRET',
    'D1_AUTH_URL',
    'D1_REALM',
    'D1_CLIENT_CMS',
    'D1_MCP_URL',
  ];

  const missing = required.filter((key) => !env[key]);

  if (missing.length) {
    throw new Error(
      `Missing MCP environment variables: ${missing.join(', ')}`
    );
  }

  const transport = new StdioClientTransport({
    command: server.command,
    args: server.args || [],
    env,
    stderr: 'inherit',
  });

  const client = new Client({
    name: 'shipnext-delhivery-test',
    version: '1.0.0',
  });

  try {
    await client.connect(transport);

    const result = await client.listTools();
    for (const tool of result.tools) {
  if (
    [
      'shipment-search',
      'list-sale-orders-es',
      'create-sale-order-b2c',
      'list-pickup-locations',
    ].includes(tool.name)
  ) {
    console.log(`\n========== ${tool.name} ==========`);
    console.log(JSON.stringify(tool.inputSchema, null, 2));
  }
}
    const lookupTools = [
  'list-channels',
  'list-pickup-locations',
  'list-client-mappings',
  'get-wallet-details',
];

for (const name of lookupTools) {
  try {
    console.log(`\n========== ${name} ==========`);

    const response = await client.callTool({
      name,
      arguments: {},
    });

    console.log(JSON.stringify(response, null, 2));
  } catch (error) {
    console.log(`${name} failed:`, error.message);
  }
}

    console.log('\nDelhivery MCP connected successfully.');
console.log('\nALL DELHIVERY TOOLS:');

for (const tool of result.tools) {
  console.log(tool.name);
}
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error('MCP connection failed:', error.message);
  process.exitCode = 1;
});
