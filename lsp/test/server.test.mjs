// Testes do servidor LSP: sobe lsp/server.js como processo filho e fala JSON-RPC por stdio.
// Rodar: npm run test:lsp (usa o `ofs` do PATH, ou OFS_BIN).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const server = join(dirname(fileURLToPath(import.meta.url)), '..', 'server.js');
const hasOfs = spawnSync(process.env.OFS_BIN || 'ofs', ['version']).status === 0;

function start() {
  const proc = spawn(process.execPath, [server], { stdio: ['pipe', 'pipe', 'pipe'] });
  const messages = [];
  const waiters = [];
  let buf = Buffer.alloc(0);
  proc.stdout.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      const sep = buf.indexOf('\r\n\r\n');
      if (sep < 0) return;
      const len = Number(/Content-Length: (\d+)/.exec(buf.subarray(0, sep).toString())[1]);
      if (buf.length < sep + 4 + len) return;
      messages.push(JSON.parse(buf.subarray(sep + 4, sep + 4 + len).toString('utf8')));
      buf = buf.subarray(sep + 4 + len);
      for (const w of waiters.splice(0)) w();
    }
  });
  const send = (msg) => {
    const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...msg }));
    proc.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
    proc.stdin.write(body);
  };
  // Espera ate uma mensagem que case com o predicado (com limite de tempo).
  const until = (pred, ms = 20000) =>
    new Promise((resolveFn, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout esperando mensagem do servidor')), ms);
      const check = () => {
        const found = messages.find(pred);
        if (found) {
          clearTimeout(timer);
          resolveFn(found);
        } else waiters.push(check);
      };
      check();
    });
  return { proc, send, until };
}

test('initialize anuncia sync e definicao, shutdown e exit encerram com 0', async () => {
  const { proc, send, until } = start();
  send({ id: 1, method: 'initialize', params: { processId: null, capabilities: {} } });
  const init = await until((m) => m.id === 1);
  assert.equal(init.result.capabilities.definitionProvider, true);
  assert.equal(init.result.capabilities.textDocumentSync.openClose, true);
  assert.equal(init.result.capabilities.textDocumentSync.change, 1);

  send({ method: 'initialized', params: {} });
  send({ id: 2, method: 'shutdown' });
  const shut = await until((m) => m.id === 2);
  assert.equal(shut.result, null);

  send({ method: 'exit' });
  const code = await new Promise((r) => proc.on('exit', r));
  assert.equal(code, 0);
});

test('didOpen de arquivo com erro publica diagnostico com range', { skip: !hasOfs && 'ofs ausente' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ofs-lsp-'));
  const file = join(dir, 'bad.ofs');
  const text = 'core main() {\n    echo(zzz);\n}\n';
  writeFileSync(file, text);
  const uri = pathToFileURL(file).href;

  const { proc, send, until } = start();
  send({ id: 1, method: 'initialize', params: {} });
  await until((m) => m.id === 1);
  send({ method: 'textDocument/didOpen', params: { textDocument: { uri, languageId: 'ofs', version: 1, text } } });

  const pub = await until((m) => m.method === 'textDocument/publishDiagnostics' && m.params.uri === uri);
  const d = pub.params.diagnostics.find((x) => x.message.includes("'zzz'"));
  assert.ok(d, `diagnostico de 'zzz' ausente: ${JSON.stringify(pub.params.diagnostics)}`);
  assert.equal(d.severity, 1);
  assert.deepEqual(d.range, { start: { line: 1, character: 9 }, end: { line: 1, character: 12 } });

  send({ id: 2, method: 'shutdown' });
  send({ method: 'exit' });
  await new Promise((r) => proc.on('exit', r));
});

test('definition leva a chamada de funcao a sua declaracao', { skip: !hasOfs && 'ofs ausente' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ofs-lsp-'));
  const file = join(dir, 'good.ofs');
  const src = 'vein soma(a: stone) -> stone {\n    return a;\n}\ncore main() {\n    forge y: stone = soma(2);\n}\n';
  writeFileSync(file, src);
  const uri = pathToFileURL(file).href;
  const callLine = src.split('\n')[4];
  const character = callLine.indexOf('soma') + 1; // dentro do nome da chamada

  const { proc, send, until } = start();
  send({ id: 1, method: 'initialize', params: {} });
  await until((m) => m.id === 1);
  send({
    id: 2,
    method: 'textDocument/definition',
    params: { textDocument: { uri }, position: { line: 4, character } },
  });
  const res = await until((m) => m.id === 2);
  assert.equal(res.result.uri, uri);
  assert.deepEqual(res.result.range.start, { line: 0, character: 5 });
  assert.equal(readFileSync(file, 'utf8'), src, 'o servidor nao pode alterar o arquivo');

  send({ id: 3, method: 'shutdown' });
  send({ method: 'exit' });
  await new Promise((r) => proc.on('exit', r));
});

// Sobe o servidor, abre um arquivo com o texto dado e espera a primeira publicacao para ele.
async function openAndWait(file, text) {
  const uri = pathToFileURL(file).href;
  const session = start();
  session.send({ id: 1, method: 'initialize', params: {} });
  await session.until((m) => m.id === 1);
  session.send({ method: 'textDocument/didOpen', params: { textDocument: { uri, languageId: 'ofs', version: 1, text } } });
  const pub = await session.until((m) => m.method === 'textDocument/publishDiagnostics' && m.params.uri === uri);
  return { ...session, uri, pub };
}

async function closeSession({ proc, send }) {
  send({ id: 99, method: 'shutdown' });
  send({ method: 'exit' });
  await new Promise((r) => proc.on('exit', r));
}

test('didChange usa o buffer (sem salvar) e nao altera o arquivo', { skip: !hasOfs && 'ofs ausente' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ofs-lsp-'));
  const file = join(dir, 'buf.ofs');
  const saved = 'core main() {\n    echo("ok");\n}\n';
  writeFileSync(file, saved);
  const s = await openAndWait(file, saved);
  assert.equal(s.pub.params.diagnostics.length, 0);

  const edited = 'core main() {\n    echo(zzz);\n}\n';
  s.send({
    method: 'textDocument/didChange',
    params: { textDocument: { uri: s.uri, version: 2 }, contentChanges: [{ text: edited }] },
  });
  const pub = await s.until((m) => m.method === 'textDocument/publishDiagnostics' && m.params.uri === s.uri && m.params.diagnostics.length > 0);
  assert.ok(pub.params.diagnostics.some((x) => x.message.includes("'zzz'")));
  assert.equal(readFileSync(file, 'utf8'), saved, 'o disco nao pode mudar');
  await closeSession(s);
});

test('colunas usam UTF-16: acento e emoji antes do erro', { skip: !hasOfs && 'ofs ausente' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ofs-lsp-'));
  const file = join(dir, 'uni.ofs');
  const text = 'core main() {\n    echo("çã😀"); echo(zzz);\n}\n';
  writeFileSync(file, text);
  const s = await openAndWait(file, text);
  const d = s.pub.params.diagnostics.find((x) => x.message.includes("'zzz'"));
  assert.ok(d, JSON.stringify(s.pub.params.diagnostics));
  // 'zzz' esta no caractere 23 em UTF-16 (ofs reporta 22 codepontos; o emoji ocupa 2 unidades)
  assert.deepEqual(d.range, { start: { line: 1, character: 23 }, end: { line: 1, character: 26 } });
  await closeSession(s);
});

test('definition com acento e emoji antes da chamada', { skip: !hasOfs && 'ofs ausente' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ofs-lsp-'));
  const file = join(dir, 'defuni.ofs');
  const text = 'vein soma(a: stone) -> stone {\n    return a;\n}\ncore main() {\n    echo("çã😀"); forge y: stone = soma(2);\n}\n';
  writeFileSync(file, text);
  const s = await openAndWait(file, text);
  const character = text.split('\n')[4].indexOf('soma') + 1;
  s.send({ id: 2, method: 'textDocument/definition', params: { textDocument: { uri: s.uri }, position: { line: 4, character } } });
  const res = await s.until((m) => m.id === 2);
  assert.deepEqual(res.result.range.start, { line: 0, character: 5 });
  await closeSession(s);
});

test('erro de modulo anexado vai para o modulo, e o erro de attach vai para o arquivo aberto', { skip: !hasOfs && 'ofs ausente' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ofs-lsp-'));
  mkdirSync(join(dir, 'lib'));
  const mod = join(dir, 'lib', 'mod.ofs');
  writeFileSync(mod, 'vein soma(a: stone) -> stone {\n    return a + zzz;\n}\n');
  const file = join(dir, 'main.ofs');
  const text = 'attach {F:lib/mod.ofs}\ncore main() {\n    forge y: stone = soma(2);\n}\n';
  writeFileSync(file, text);
  const s = await openAndWait(file, text);
  const modPub = await s.until((m) => m.method === 'textDocument/publishDiagnostics' && m.params.uri === pathToFileURL(mod).href);
  assert.ok(modPub.params.diagnostics.some((x) => x.message.includes("'zzz'")));
  assert.ok(!s.pub.params.diagnostics.some((x) => x.message.includes("'zzz'")), 'erro do modulo nao pode aparecer no arquivo aberto');
  await closeSession(s);
});

test('OFS_LSP_SERVER faz o launcher `ofs lsp` iniciar o servidor', { skip: !hasOfs && 'ofs ausente' }, () => {
  const r = spawnSync(process.env.OFS_BIN || 'ofs', ['lsp'], {
    input: '',
    env: { ...process.env, OFS_LSP_SERVER: server },
    timeout: 20000,
  });
  assert.equal(r.status, 0, r.stderr?.toString());
  assert.ok(!String(r.stderr).includes('nao encontrado'));
});
