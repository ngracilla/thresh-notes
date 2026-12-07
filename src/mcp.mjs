// Minimal stdio JSON-RPC client for the pinned Apple Notes MCP server (command and args come from .mcp.json).
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';

export function serverCommand(mcpJsonPath = new URL('../.mcp.json', import.meta.url)) {
  const cfg = JSON.parse(readFileSync(mcpJsonPath, 'utf8')).mcpServers['apple-notes'];
  return { command: cfg.command, args: cfg.args };
}

export async function connect() {
  const { command, args } = serverCommand();
  const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'ignore'] });
  const pending = new Map();
  let nextId = 1;
  createInterface({ input: child.stdout }).on('line', (line) => {
    let m;
    try { m = JSON.parse(line); } catch { return; }
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params, timeoutMs = 120000) => new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); resolve({ error: 'timeout' }); } }, timeoutMs);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  await send('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'thresh', version: '0' } });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  // call(): returns { ok, timedOut, data (structuredContent), text }. Never throws.
  const call = async (name, args = {}, timeoutMs) => {
    const r = await send('tools/call', { name, arguments: args }, timeoutMs);
    if (r.error === 'timeout') return { ok: false, timedOut: true, data: null, text: '' };
    return { ok: !(r.error || r.result?.isError), timedOut: false, data: r.result?.structuredContent ?? null, text: (r.result?.content ?? []).map((c) => c.text).join('') };
  };
  return { call, close: () => child.kill() };
}
