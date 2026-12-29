/**
 * Standalone stdio MCP server (`trivial-mcp`) for Gemini CLI, Claude Desktop,
 * Cursor, or any MCP client. Reads `~/.trivial/live-state.json` + canonical
 * `content/` JSONs directly — works even when the browser or companion is closed.
 *
 * Usage:
 *   npm run mcp
 *   node tools/mcp-server.ts
 */

import {
  TrivialCompanionStore,
  handleMcpJsonRpc
} from './mcp/core.ts';

const MAX_STDIO_LINE_BYTES = 2_000_000;

const store = new TrivialCompanionStore();
let chunks: Buffer[] = [];
let bufferedBytes = 0;
let droppingOversizedLine = false;

function handleLine(line: string): void {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req: unknown;
  try {
    req = JSON.parse(trimmed);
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
    return;
  }
  const reply = handleMcpJsonRpc(req, store);
  if (reply) {
    process.stdout.write(JSON.stringify(reply) + '\n');
  }
}

process.stdin.on('data', (chunk: Buffer | string) => {
  const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
  let offset = 0;
  while (offset < buf.length) {
    const nl = buf.indexOf(0x0a, offset);
    if (nl === -1) {
      if (!droppingOversizedLine) {
        const slice = buf.subarray(offset);
        if (bufferedBytes + slice.length > MAX_STDIO_LINE_BYTES) {
          chunks = [];
          bufferedBytes = 0;
          droppingOversizedLine = true;
        } else {
          chunks.push(slice);
          bufferedBytes += slice.length;
        }
      }
      break;
    }
    const piece = buf.subarray(offset, nl);
    if (droppingOversizedLine || bufferedBytes + piece.length > MAX_STDIO_LINE_BYTES) {
      chunks = [];
      bufferedBytes = 0;
      droppingOversizedLine = false;
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32600, message: 'Request line exceeds maximum size' }
        }) + '\n'
      );
    } else {
      const full = chunks.length > 0 ? Buffer.concat([...chunks, piece]) : piece;
      chunks = [];
      bufferedBytes = 0;
      handleLine(full.toString('utf8'));
    }
    offset = nl + 1;
  }
});

process.stdin.on('end', () => {
  if (!droppingOversizedLine && bufferedBytes > 0) {
    const full = Buffer.concat(chunks);
    chunks = [];
    bufferedBytes = 0;
    handleLine(full.toString('utf8'));
  }
});
