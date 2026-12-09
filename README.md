# ofs-language

Testes, amostras e análise da grammar TextMate da linguagem **Obsidian Fault Script (OFS)**.

A grammar oficial fica no repositório da linguagem, em `src/grammar/`. Aqui está uma cópia
(`syntaxes/ofs.tmLanguage.json`) usada para testar com o mesmo motor do VS Code
(`vscode-textmate` + `vscode-oniguruma`).

## Conteúdo

| Caminho | O que é |
|---|---|
| `syntaxes/ofs.tmLanguage.json` | Grammar TextMate (`source.ofs`), cópia da oficial |
| `tests/tokenize.mjs` | Tokeniza um arquivo `.ofs` e mostra o escopo de cada trecho |
| `tests/grammar.test.mjs` | 27 testes de regressão (escopos de keywords, tipos, contratos, strings, comentários, attach) |
| `tests/snippets/` | Trechos de construções da referência usados para inspeção manual |
| `samples/` | 13 arquivos `.ofs` reais (compilador, stdlib e ferramentas), para testes e amostras do Linguist |

## Uso

```bash
npm install
npm test                                  # roda os 27 testes
node tests/tokenize.mjs samples/parser.ofs # mostra os escopos linha a linha
```

## Estado

- Todas as palavras reservadas da referência (63 entradas) estão na grammar.
- Contratos (`mineral`, `grain`, `bearing`, `settle`, `value`, `result`), `geode`, `attach` com `F:`,
  strings com escapes e comentários `//!` são tratados.
- `tests/snippets/constructs.ofs` foi inspecionado à mão e não mostrou erros de escopo.
  O `F` de `attach {F:...}` aparece como `keyword.operator`; é escolha da grammar, não erro.
- Não há suporte a `f"..."`: a referência da linguagem não define essa sintaxe.

## O que não está aqui (e por quê)

- **Extensão do VS Code.** Já existe, oficial, em `src/vscode-extension/` do repositório da linguagem
  (v3.0.0, com diagnósticos, autocomplete e debugger). Criar outra com o mesmo id `ofs` causaria conflito.
- **Mudanças no compilador ou na linguagem.** Ficam no repositório oficial. Esta pasta só testa a grammar.
- **Registro no GitHub (Linguist).** Exige pelo menos 2000 arquivos `.ofs` públicos indexados no último
  ano, sem forks. Ver `docs/linguist-pr.md` no repositório oficial. Hoje não atinge esse limite.
