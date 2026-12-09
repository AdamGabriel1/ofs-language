# translate_bench: cobertura de `ofs translate`

Mede o que `ofs translate` traduz de C para OFS, e se o OFS gerado passa em `ofs check`.

## Como refazer a medição

```sh
./measure.sh
```

O script traduz cada `*.c` para `out/<nome>.ofs`, roda `ofs check` na saída e imprime a tabela.
Logs: `out/<nome>.translate.err` (stderr do translate) e `out/<nome>.check.log`.

Critérios:
- **Traduziu**: `sim` se nenhuma função ficou de fora; `parcial (N)` se N funções não foram traduzidas; `nao` se o translate falhou.
- **Passou no check**: código de saída de `ofs check` sobre o `.ofs` gerado (não testa semântica).
- **Não traduzido**: avisos `[AVISO DE TRADUCAO ...]` do stderr.

## Programas

- `01_arith.c`: aritmética inteira e chamada de função
- `02_loops.c`: `for`, `while`, `do-while`
- `03_funcs.c`: recursão e operador `?:`
- `04_pointers.c`: ponteiros para `int`, desreferência e `&`
- `05_structs.c`: `struct` passada por valor
- `06_strings.c`: `char *`, laço sobre string e chamada a `strlen` (libc)
- `07_conditionals.c`: `switch` simples e `if/else if/else`
- `08_limites_nao_traduzidos.c`: caso de controle com `union` e ponteiro para `struct`, que `docs/TOOLS.md` lista como não traduzidos

## Resultado

| Programa | Traduziu | Passou no check | Nao traduzido (mensagens do translate) |
|---|---|---|---|
| 01_arith.c | sim | sim | nenhum |
| 02_loops.c | sim | sim | nenhum |
| 03_funcs.c | sim | sim | nenhum |
| 04_pointers.c | sim | sim | nenhum |
| 05_structs.c | sim | sim | nenhum |
| 06_strings.c | sim | sim | nenhum |
| 07_conditionals.c | sim | sim | nenhum |
| 08_limites_nao_traduzidos.c | parcial (2 nao traduzida) | sim | 08_limites_nao_traduzidos.c:15 -- nao traduzido: usa_union (tipo de variavel nao suportado);08_limites_nao_traduzidos.c:25 -- nao traduzido: main (depende de 'usa_union', que nao foi traduzida) |

Versão do compilador: `ofs version` 3.0.11 (`/usr/bin/ofs`). Clang: 23.1.5 (`/usr/bin/clang`).
