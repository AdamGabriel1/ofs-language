#!/usr/bin/env node
// Servidor LSP minimo para OFS: diagnosticos via `ofs check` e definicao via `ofs symbols`.
// JSON-RPC sobre stdio com cabecalho Content-Length. Sem dependencias externas.
// Usa o buffer do editor (sincronizacao completa): cada analise grava o buffer num arquivo
// temporario em os.tmpdir() e o apaga em seguida.
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// O launcher `ofs lsp` define OFS_LSP_COMPILER como ele mesmo.
const OFS = process.env.OFS_LSP_COMPILER || process.env.OFS_BIN || 'ofs';
const DEBOUNCE_MS = 300;
let shuttingDown = false;
const docs = new Map(); // caminho -> { text, version, timer, published: Set<caminho> }

function send(msg) {
  const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...msg }));
  process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
  process.stdout.write(body);
}

const notify = (method, params) => send({ method, params });
const reply = (id, result) => send({ id, result });

// Roda o compilador sem alterar arquivos: OFS_SEMI=warn nao reescreve ';' faltantes.
function runOfs(args, cwd) {
  return new Promise((done) => {
    const env = { ...process.env, NO_COLOR: '1', OFS_SEMI: 'warn' };
    execFile(OFS, args, { cwd, env, timeout: 30000, maxBuffer: 64 << 20 }, (err, stdout, stderr) => {
      if (err && err.code === 'ENOENT') console.error(`ofs nao encontrado: ${OFS}`);
      done({ stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

const pathOf = (uri) => (uri.startsWith('file:') ? fileURLToPath(uri) : null);
const uriOf = (path) => pathToFileURL(path).href;

// Colunas: `ofs check` conta codepontos Unicode e `ofs symbols` conta bytes UTF-8 (ambos 1-based).
// O LSP usa unidades UTF-16: converte nos dois sentidos com o texto da linha.
function toUtf16(line, n, unit) {
  let used = 0;
  let i = 0;
  for (const ch of line) {
    if (used >= n) break;
    used += unit === 'byte' ? Buffer.byteLength(ch) : 1;
    i += ch.length;
  }
  return i;
}

function fromUtf16(line, u16, unit) {
  let n = 0;
  for (const ch of line.slice(0, u16)) n += unit === 'byte' ? Buffer.byteLength(ch) : 1;
  return n;
}

// Texto do arquivo: o buffer, se estiver aberto; senao o disco.
const textOf = (path) => docs.get(path)?.text ?? readFileSync(path, 'utf8');

// shortcut: `attach {F:rel}` e resolvido pela pasta do arquivo, que o temporario nao tem; no
// temporario vira caminho absoluto (so as colunas dessa linha se deslocam).
const rewriteAttach = (text, dir) =>
  text.replace(/attach\s*\{\s*F:([^}]+?)\s*\}/g, (_, rel) => `attach {F:${resolve(dir, rel)}}`);

// Roda `ofs <sub>` sobre o buffer de docPath, gravado num temporario com o mesmo nome-base e .ofs.
async function runOnBuffer(docPath, sub) {
  const dir = dirname(docPath);
  const tmpDir = mkdtempSync(join(tmpdir(), 'ofs-lsp-'));
  const tmp = join(tmpDir, `${basename(docPath, extname(docPath))}.ofs`);
  try {
    writeFileSync(tmp, rewriteAttach(textOf(docPath), dir));
    const out = await runOfs([sub, tmp], dir);
    return { ...out, tmp };
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

// Linhas do `ofs check`: "[ERRO SINTATICO f.ofs:2:10]: msg", "[ERRO DE ATTACH f.ofs:1]: msg"
// (sem coluna) ou "[;] msg em f.ofs:2:23".
const RE_DIAG = /^\[([^\]]+?) ([^\s\]]+?):(\d+)(?::(\d+))?\]: (.+)$/;
const RE_SEMI = /^\[;\] (.+) em (\S+?):(\d+):(\d+)$/;
const RE_WORD = /^[\p{L}\p{N}_]*/u;

// Agrupa os diagnosticos por arquivo real: erros de modulos anexados vao para o proprio modulo.
function parseCheck(text, docPath, tmp) {
  const byFile = new Map();
  const linesCache = new Map();
  const linesOf = (p) => {
    if (!linesCache.has(p)) {
      let ls = [];
      try {
        ls = textOf(p).split('\n');
      } catch {
        // arquivo inexistente: diagnostico sem texto para sublinhar
      }
      linesCache.set(p, ls);
    }
    return linesCache.get(p);
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    let d;
    const m = RE_DIAG.exec(line);
    const s = RE_SEMI.exec(line);
    if (m) d = { category: m[1], file: m[2], line: Number(m[3]), col: m[4] && Number(m[4]), msg: m[5] };
    else if (s) d = { category: ';', msg: s[1], file: s[2], line: Number(s[3]), col: Number(s[4]) };
    else continue;
    const abs = resolve(dirname(docPath), d.file);
    const path = abs === tmp ? docPath : abs;
    const l = d.line - 1;
    const lt = linesOf(path)[l] ?? '';
    let range;
    if (d.col) {
      // Sublinha a palavra inteira quando houver, senao um caractere.
      const start = toUtf16(lt, d.col - 1, 'cp');
      const word = RE_WORD.exec(lt.slice(start))[0].length;
      range = {
        start: { line: l, character: start },
        end: { line: l, character: start + Math.max(1, word) },
      };
    } else {
      range = { start: { line: l, character: 0 }, end: { line: l, character: lt.length } };
    }
    const severity = d.category.startsWith('ERRO') ? 1 : 2;
    if (!byFile.has(path)) byFile.set(path, []);
    byFile.get(path).push({ range, severity, source: 'ofs', message: d.msg });
  }
  return byFile;
}

async function check(docPath) {
  const entry = docs.get(docPath);
  if (!entry) return;
  const { version } = entry;
  const out = await runOnBuffer(docPath, 'check');
  if (docs.get(docPath)?.version !== version) return; // o buffer mudou: a proxima analise publica
  let byFile = new Map();
  try {
    byFile = parseCheck(`${out.stdout}\n${out.stderr}`, docPath, out.tmp);
  } catch (e) {
    console.error(`falha ao ler diagnosticos: ${e.message}`);
  }
  // Publica em cada arquivo apontado pelo ofs; zera os que tinham erro na analise anterior.
  const files = new Set([docPath, ...byFile.keys(), ...entry.published]);
  for (const p of files) {
    notify('textDocument/publishDiagnostics', { uri: uriOf(p), diagnostics: byFile.get(p) ?? [] });
  }
  entry.published = new Set([docPath, ...byFile.keys()]);
}

const inside = (x, line, col) => x.line === line && col >= x.col && col < x.col + x.length;

async function definition({ textDocument, position }) {
  const docPath = pathOf(textDocument.uri);
  if (!docPath) return null;
  const dir = dirname(docPath);
  const out = await runOnBuffer(docPath, 'symbols');
  let data;
  try {
    data = JSON.parse(out.stdout);
  } catch {
    return null;
  }
  const realPath = (f) => {
    const abs = resolve(dir, f);
    return abs === out.tmp ? docPath : abs;
  };
  const lineText = (path, n) => {
    try {
      return textOf(path).split('\n')[n] ?? '';
    } catch {
      return '';
    }
  };
  const line = position.line + 1;
  const col = fromUtf16(lineText(docPath, position.line), position.character, 'byte') + 1;
  const here = (x) => realPath(x.file) === docPath && inside(x, line, col);
  const ref = data.references.find(here);
  const defId = ref ? ref.def : data.definitions.find(here)?.id;
  const target = data.definitions.find((d) => d.id === defId);
  if (!target) return null;
  const tpath = realPath(target.file);
  const tline = lineText(tpath, target.line - 1);
  const start = { line: target.line - 1, character: toUtf16(tline, target.col - 1, 'byte') };
  const end = { line: start.line, character: toUtf16(tline, target.col - 1 + target.length, 'byte') };
  return { uri: uriOf(tpath), range: { start, end } };
}

async function handle(msg) {
  const { id, method, params } = msg;
  if (method === undefined) return; // resposta do cliente: nao fazemos requisicoes
  switch (method) {
    case 'initialize':
      return reply(id, {
        capabilities: {
          textDocumentSync: { openClose: true, change: 1, save: { includeText: false } },
          definitionProvider: true,
        },
        serverInfo: { name: 'ofs-lsp', version: '0.1.0' },
      });
    case 'shutdown':
      shuttingDown = true;
      return reply(id, null);
    case 'exit':
      process.exit(shuttingDown ? 0 : 1);
    case 'textDocument/didOpen': {
      const { uri, text, version } = params.textDocument;
      const path = pathOf(uri);
      if (!path) return;
      clearTimeout(docs.get(path)?.timer);
      docs.set(path, { text, version, timer: null, published: new Set() });
      return check(path);
    }
    case 'textDocument/didChange': {
      const path = pathOf(params.textDocument.uri);
      const entry = docs.get(path);
      if (!entry) return;
      entry.text = params.contentChanges.at(-1).text; // sincronizacao completa: um item
      entry.version = params.textDocument.version;
      clearTimeout(entry.timer);
      entry.timer = setTimeout(() => {
        check(path).catch((e) => console.error(`erro em check: ${e.stack}`));
      }, DEBOUNCE_MS);
      return;
    }
    case 'textDocument/didSave': {
      const path = pathOf(params.textDocument.uri);
      const entry = docs.get(path);
      if (!entry) return;
      clearTimeout(entry.timer);
      return check(path);
    }
    case 'textDocument/didClose': {
      const path = pathOf(params.textDocument.uri);
      clearTimeout(docs.get(path)?.timer);
      docs.delete(path); // fechar descarta o buffer; a definicao volta a ler o disco
      return;
    }
    case 'textDocument/definition':
      return reply(
        id,
        await definition(params).catch((e) => {
          console.error(`erro em definition: ${e.message}`);
          return null;
        }),
      );
    default:
      if (id !== undefined) send({ id, error: { code: -32601, message: `metodo nao suportado: ${method}` } });
  }
}

let buf = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  for (;;) {
    const sep = buf.indexOf('\r\n\r\n');
    if (sep < 0) return;
    const len = Number(/Content-Length: *(\d+)/i.exec(buf.subarray(0, sep).toString('ascii'))?.[1]);
    if (!len) {
      buf = buf.subarray(sep + 4);
      continue;
    }
    if (buf.length < sep + 4 + len) return;
    const body = buf.subarray(sep + 4, sep + 4 + len).toString('utf8');
    buf = buf.subarray(sep + 4 + len);
    let msg;
    try {
      msg = JSON.parse(body);
    } catch {
      send({ id: null, error: { code: -32700, message: 'JSON invalido' } });
      continue;
    }
    handle(msg).catch((e) => console.error(`erro em ${msg.method}: ${e.stack}`));
  }
});
process.stdin.on('end', () => process.exit(0));
