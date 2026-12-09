// Regressão da grammar OFS: cada caso confirma o escopo de um token importante.
// Rodar: npm test (executa node --test tests/grammar.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGrammar, tokenizeLines } from './tokenize.mjs';

const grammar = await loadGrammar();

// Procura o token com o texto dado na linha e confere o último escopo.
async function scopeOf(source, text, line = 0) {
  const lines = await tokenizeLines(source, grammar);
  const tok = lines[line].find((t) => t.text.includes(text));
  assert.ok(tok, `texto ${JSON.stringify(text)} não encontrado na linha ${line + 1}`);
  return tok.scopes.at(-1) ?? null;
}

const cases = [
  ['palavra de controle', 'core main() {}', 'core', 'keyword.control.ofs'],
  ['declaração de vein', 'vein soma(a: stone) -> stone {}', 'vein', 'keyword.control.ofs'],
  ['nome de função', 'vein soma(a: stone) {}', 'soma', 'entity.name.function.ofs'],
  ['tipo primitivo', 'forge x: stone = 0;', 'stone', 'storage.type.ofs'],
  ['palavra de tipo', 'forge t: obsidian = "";', 'obsidian', 'storage.type.ofs'],
  ['número decimal', 'forge x = 42;', '42', 'constant.numeric.ofs'],
  ['número hexadecimal', 'forge x = 0xFF;', '0xFF', 'constant.numeric.ofs'],
  ['operador composto', 'x += 1;', '+=', 'keyword.operator.ofs'],
  ['booleano', 'forge b = true;', 'true', 'constant.language.boolean.ofs'],
  ['comentário de linha', '// nota', '// nota', 'comment.line.double-slash.ofs'],
  ['comentário de módulo', '//! doc', '//! doc', 'comment.line.double-slash.ofs'],
  ['string', 'echo("oi");', '"', 'string.quoted.double.ofs'],
  ['escape em string', 'echo("a\\nb");', '\\n', 'constant.character.escape.ofs'],
  ['attach de biblioteca', 'attach {net}', 'net', 'entity.name.module.ofs'],
  ['attach de arquivo', 'attach {F:lib/x.ofs}', 'lib/x.ofs', 'string.unquoted.ofs'],
  ['contrato: mineral', 'mineral UserId = ingot grain value > 0', 'mineral', 'keyword.other.contract.ofs'],
  ['contrato: value', 'mineral UserId = ingot grain value > 0', 'value', 'variable.language.contract.ofs'],
  ['contrato: bearing', '    bearing b != 0', 'bearing', 'keyword.other.contract.ofs'],
  ['contrato: settle', '    settle result * b == a', 'settle', 'keyword.other.contract.ofs'],
  ['contrato: result', '    settle result * b == a', 'result', 'variable.language.contract.ofs'],
  ['geode (closure)', 'geode (k) -> stone { }', 'geode', 'keyword.other.geode.ofs'],
  ['bloco de baixo nível', 'fracture { }', 'fracture', 'keyword.control.ofs'],
  ['intrínseca fault_', 'fault_swap(a, b);', 'fault_swap', 'support.function.intrinsic.ofs'],
];

for (const [name, src, text, scope] of cases) {
  test(`escopo: ${name}`, async () => {
    assert.equal(await scopeOf(src, text), scope);
  });
}

test('palavra reservada dentro de string não vira keyword', async () => {
  // "core" dentro de aspas deve ser string, não keyword.control.
  const lines = await tokenizeLines('echo("core vein");', grammar);
  const kw = lines[0].filter((t) => t.scopes.at(-1) === 'keyword.control.ofs');
  assert.equal(kw.length, 1, 'só a chamada echo é keyword');
  assert.equal(kw[0].text, 'echo');
});

test('palavra reservada dentro de comentário não vira keyword', async () => {
  const lines = await tokenizeLines('// core vein if', grammar);
  assert.ok(lines[0].every((t) => t.scopes.at(-1) !== 'keyword.control.ofs'));
});

test('grain como nome de variável não é contrato', async () => {
  const src = 'forge grain: ingot = 3;';
  assert.notEqual(await scopeOf(src, 'grain'), 'keyword.other.contract.ofs');
});

test('string sem aspa de fechamento não vaza para a linha seguinte', async () => {
  const lines = await tokenizeLines('echo("abc);\nforge x = 42;', grammar);
  const next = lines[1].find((t) => t.text.includes('forge'));
  assert.equal(next.scopes.at(-1), 'keyword.control.ofs');
  assert.ok(lines[1].some((t) => t.text.includes('42') && t.scopes.at(-1) === 'constant.numeric.ofs'));
});

test('escopos reais em trechos dos samples', async () => {
  const { readFileSync } = await import('node:fs');
  const { join, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'samples');
  const cases = [
    ['site_exemplo/md2html.ofs', 'vein md_starts', 'md_starts', 'entity.name.function.ofs'],
    ['site_generator.ofs', 'attach {F:site_exemplo/md2html.ofs}', 'site_exemplo/md2html.ofs', 'string.unquoted.ofs'],
    ['collections.ofs', 'cycle (forge i', '++', 'keyword.operator.ofs'],
    ['bedrock_gateway.ofs', 'extern vein', 'ofs_stone_to_obsidian', 'entity.name.function.ofs'],
    ['android.ofs', 'poke(cb, 0, fault_addr', 'fault_addr', 'support.function.intrinsic.ofs'],
  ];
  for (const [file, snippet, text, scope] of cases) {
    const src = readFileSync(join(dir, file), 'utf8');
    const line = src.split(/\r?\n/).findIndex((l) => l.includes(snippet));
    assert.ok(line >= 0, `${file}: trecho ${JSON.stringify(snippet)} não encontrado`);
    assert.equal(await scopeOf(src, text, line), scope, `${file}:${line + 1}`);
  }
});

test('arquivos reais do corpus tokenizam sem erro', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { join, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'samples');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.ofs'))) {
    const lines = await tokenizeLines(readFileSync(join(dir, f), 'utf8'), grammar);
    assert.ok(lines.length > 0, f);
  }
});
