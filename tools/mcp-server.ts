/**
 * Standalone stdio MCP server (`trivial-mcp`) for Gemini CLI, Claude Desktop,
 * Cursor, or any MCP client. Reads `~/.trivial/live-state.json` + canonical
 * `content/` JSONs directly — works even when the browser or companion is closed.
 *
 * Usage:
 *   npm run mcp
 *   node tools/mcp-server.ts
 */

import readline from 'node:readline';
import {
  TrivialCompanionStore,
  handleMcpJsonRpc,
  type JsonRpcRequest
} from './mcp/core.ts';

const store = new TrivialCompanionStore();
const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed) as JsonRpcRequest;
    const reply = handleMcpJsonRpc(req, store);
    if (reply) {
      process.stdout.write(JSON.stringify(reply) + '\n');
    }
  } catch (err) {
    process.stderr.write(
      `[trivial-mcp] Invalid JSON-RPC line: ${err instanceof Error ? err.message : String(err)}\n`
    );
    process.stdout.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' }
      }) + '\n'
    );
  }
});
