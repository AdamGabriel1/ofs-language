# Servidor LSP mínimo da linguagem OFS (alternativa)

> **Recomendado:** o servidor oficial do projeto upstream, `src/vscode-extension/src/lsp/server.js`
> (repositório `Samwns/Obsidian-Fault-Script`). Ele cobre mais recursos (referências, renomear,
> completar e hover) e foi validado aqui: handshake e diagnóstico passam via
> `OFS_LSP_SERVER=<caminho> ofs lsp`. Este servidor fica como alternativa mínima, sem
> dependências, para quem não quer depender do upstream.

Servidor Language Server Protocol mínimo, em Node, sem dependências externas. Fala JSON-RPC
sobre stdio (cabeçalho `Content-Length`) e usa o compilador `ofs` instalado no PATH.

## Recursos

- `didOpen`, `didChange` e `didSave`: publica diagnósticos vindos de `ofs check` sobre o
  **buffer do editor** (sincronização completa). Em `didChange` a análise espera 300 ms (debounce).
- `textDocument/definition`: leva uma referência à sua declaração, usando `ofs symbols` sobre o
  buffer.
- Não altera arquivos: o `ofs` roda com `OFS_SEMI=warn` e `NO_COLOR=1`. O buffer é gravado num
  arquivo temporário em `os.tmpdir()` (mesmo nome-base, extensão `.ofs`) e apagado logo depois.
- Colunas: `ofs check` conta codepontos Unicode e `ofs symbols` conta bytes UTF-8; o servidor
  converte as duas para as unidades UTF-16 do LSP usando o texto da linha.
- Erros em módulos anexados são publicados no arquivo do módulo; `attach` que não resolve aparece
  na linha do `attach` do arquivo aberto.

## Como rodar

```bash
node lsp/server.js            # servidor em stdio, para o cliente LSP do editor
OFS_BIN=/caminho/ofs node lsp/server.js   # usa outro binário ofs
npm run test:lsp              # testes do servidor (sobe o processo e fala LSP)
```

Para o editor, configure um cliente LSP genérico com o comando `node /caminho/para/lsp/server.js`
e o idioma `ofs` associado à extensão `.ofs`.

### Pelo launcher `ofs lsp`

O comando `ofs lsp` procura o servidor nesta ordem: `OFS_LSP_SERVER`, `lsp/server.js` ao lado do
launcher, instalação do pacote e checkout do repositório. Para usar este servidor sem alterar o
launcher instalado (`/usr/bin/ofs`, do sistema):

```bash
OFS_LSP_SERVER=/home/adam/adam/github/ofs-language/lsp/server.js ofs lsp
```

O launcher exporta `OFS_LSP_COMPILER` (ele mesmo) e o servidor o usa para `check` e `symbols`,
com o mesmo compilador e stdlib. `OFS_BIN` só vale quando o servidor roda sem o launcher.

## Limitações

- Erros em módulos anexados (`attach`) vão para o arquivo do módulo, não para o arquivo aberto.
  Se o módulo não estiver aberto, o erro aparece só no painel de problemas do editor. Um mesmo
  módulo pode receber diagnósticos de dois arquivos abertos; o último a analisar vence.
- `attach {F:caminho}` relativo é resolvido pela pasta do arquivo. No temporário o caminho vira
  absoluto (`shortcut: colunas da linha do attach ficam deslocadas no buffer temporário, só afeta
  diagnósticos nessa linha; upgrade: quando o ofs aceitar um diretório base por argumento`).
- `definition` lê os módulos anexados do disco (só o arquivo com o cursor usa o buffer).
- Só uma mensagem por diagnóstico (sem `hint`), com o range da palavra ou de um caractere.
- Sem hover, autocomplete, renomear ou referências; só definição.
- Caminhos com espaço podem não ser lidos da saída do `ofs`.
- Se `ofs` não existir, o servidor só escreve no stderr e não publica nada.
