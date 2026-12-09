# site_exemplo

Exemplo de gerador de site estático em OFS: converte Markdown (`content/*.md`) em HTML (`public/*.html`), usando `md2html.ofs`.

## Estrutura

- `content/` — páginas de origem em Markdown.
- `public/` — HTML gerado (não editar à mão).
- `md2html.ofs` — conversor Markdown -> HTML e `md_convert_dir`.
- `build.ofs` — gera `public/` a partir de `content/`.
- `md2html_test.ofs` — testes; sai com exit 1 se algum caso falhar.
- `fixtures/sem_h1/` — entrada do teste de fallback do título (sem `# `).
- `teste_saida/` — saída gerada pelo teste (ignorada pelo git).

## Uso

Rode sempre a partir da pasta `samples/` (os caminhos são relativos a ela):

```
cd samples
ofs run site_exemplo/build.ofs          # gera site_exemplo/public/*.html
ofs run site_generator.ofs              # mesmo resultado, a partir de samples/
OFS_SEMI=warn ofs run site_exemplo/md2html_test.ofs   # testes: esperado "TODOS OK"
```

Verificação de tipos: `OFS_SEMI=warn ofs check site_exemplo/build.ofs`.

## Suporte de Markdown

- `# a` a `###### f`: títulos. O `<title>` da página é o texto do primeiro `# ` do arquivo; sem H1, usa o nome do arquivo.
- Parágrafos (linhas consecutivas são unidas; linha em branco separa).
- Listas com `- ` (`<ul>`) e numeradas com `1. ` (`<ol>`). Uma lista por bloco; trocar de tipo abre outra lista.
- Blocos de código com ``` e código inline com crase.
- `**negrito**` e `*itálico*`, em texto comum.
- `[texto](url)` e `![alt](src)`.
- HTML cru é escapado (`<`, `>`, `&`, `"`), nunca é emitido como tag.

## Limitações

- Sem listas aninhadas, citações (`>`), tabelas, HTML permitido, nem front matter.
- Negrito e itálico não aninham: em `**x *y* z**` os asteriscos internos saem literais. Não há formatação dentro de código inline nem de texto de link.
- Imagens e links não podem ter `]` ou `)` no texto ou na URL.
- Links e imagens com esquema `javascript:`, `data:` ou `vbscript:` viram `href="#"` (ou `src="#"`). A checagem ignora caixa, espaços e tabs. Outras URLs não são validadas.
- O `<title>` não aceita formatação: `**` ou crase no H1 aparecem literais.
- Não há índice, menu de navegação, CSS nem cópia de imagens: o `src` das imagens deve existir no destino.
- `md_convert_dir` não é recursivo: só converte `.md` no nível da pasta de entrada.
