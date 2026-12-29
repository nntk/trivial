/**
 * Prints the exact `~/.gemini/settings.json` MCP configuration snippet
 * for connecting Gemini CLI to Trivial's local MCP server.
 *
 * Usage:
 *   npm run mcp:config
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getOrCreateCompanionToken } from './mcp/core.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const portableNode =
  process.platform === 'win32' ? path.join(ROOT, '.tools', 'node', 'node.exe') : '';
const nodeCmd = portableNode && fs.existsSync(portableNode) ? portableNode : process.execPath;
const serverPath = path.join(ROOT, 'tools', 'mcp-server.ts');
const token = getOrCreateCompanionToken();
const rawPort = Number(process.env.TRIVIAL_COMPANION_PORT || 4177);
const port = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 4177;

const snippet = {
  mcpServers: {
    trivial: {
      command: nodeCmd,
      args: [serverPath]
    }
  }
};

const httpSnippet = {
  mcpServers: {
    trivial: {
      httpUrl: `http://127.0.0.1:${port}/mcp`,
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  }
};

console.log('=== Option A: Standalone stdio MCP (works even when companion is stopped) ===');
console.log(JSON.stringify(snippet, null, 2));
console.log('\n=== Option B: Streamable HTTP MCP (requires `npm run companion` running) ===');
console.log(JSON.stringify(httpSnippet, null, 2));
console.log(`\nCompanion pairing token (paste into Trivial -> Settings -> Cloud & MCP Sync):\n${token}`);
