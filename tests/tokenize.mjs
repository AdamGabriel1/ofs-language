// Tokeniza arquivos .ofs com a grammar TextMate usando o mesmo motor do VS Code.
// Uso: node tests/tokenize.mjs <arquivo.ofs> [--tokens]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vsctm from 'vscode-textmate';
import oniguruma from 'vscode-oniguruma';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const wasm = readFileSync(join(root, 'node_modules/vscode-oniguruma/release/onig.wasm')).buffer;
await oniguruma.loadWASM(wasm);

const registry = new vsctm.Registry({
  onigLib: Promise.resolve({
    createOnigScanner: (patterns) => new oniguruma.OnigScanner(patterns),
    createOnigString: (s) => new oniguruma.OnigString(s),
  }),
  loadGrammar: async (scope) => {
    if (scope !== 'source.ofs') return null;
    const raw = readFileSync(join(root, 'syntaxes/ofs.tmLanguage.json'), 'utf8');
    return vsctm.parseRawGrammar(raw, 'ofs.tmLanguage.json');
  },
});

export async function loadGrammar() {
  const g = await registry.loadGrammar('source.ofs');
  if (!g) throw new Error('grammar source.ofs não carregou');
  return g;
}

// Retorna [{ text, scopes: [...] }] por linha.
export async function tokenizeLines(source, grammar = null) {
  const g = grammar ?? (await loadGrammar());
  const lines = source.split(/\r?\n/);
  const out = [];
  let state = vsctm.INITIAL;
  for (const line of lines) {
    const res = g.tokenizeLine(line, state);
    const toks = res.tokens.map((t) => ({
      text: line.substring(t.startIndex, t.endIndex),
      scopes: t.scopes.slice(1),
    }));
    out.push(toks);
    state = res.ruleStack;
  }
  return out;
}

// Ao rodar direto pela linha de comando, imprime os tokens de um arquivo.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) {
    console.error('uso: node tests/tokenize.mjs <arquivo.ofs>');
    process.exit(2);
  }
  const lines = await tokenizeLines(readFileSync(file, 'utf8'));
  lines.forEach((toks, i) => {
    const pretty = toks
      .filter((t) => t.text.length)
      .map((t) => `${JSON.stringify(t.text)}:${t.scopes.at(-1) ?? ''}`)
      .join('  ');
    console.log(`${String(i + 1).padStart(4)} ${pretty}`);
  });
}
