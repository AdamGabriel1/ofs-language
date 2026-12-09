#!/usr/bin/env bash
# Mede a cobertura de `ofs translate` sobre os .c deste diretorio.
# Traduziu = sim (tudo), parcial (algumas funcoes ficaram de fora), nao (falhou).
# Passou no check = resultado de `ofs check` sobre o .ofs gerado.
# Motivos = linhas "[AVISO DE TRADUCAO ...]" do stderr do translate.
set -u
cd "$(dirname "$0")"
mkdir -p out
printf '| Programa | Traduziu | Passou no check | Nao traduzido (mensagens do translate) |\n'
printf '|---|---|---|---|\n'
for c in *.c; do
  base="${c%.c}"
  out="out/$base.ofs"
  err="out/$base.translate.err"
  rm -f "$out" "$err"
  ofs translate "$c" -o "$out" >/dev/null 2>"$err"
  rc=$?
  nao=$(grep -o '[0-9]* nao traduzida' "$err" | head -1 | cut -d' ' -f1)
  if [ $rc -ne 0 ] || [ ! -s "$out" ]; then
    tr="nao (rc=$rc)"; ck="-"
  else
    if [ "${nao:-0}" -gt 0 ]; then tr="parcial ($nao nao traduzida)"; else tr="sim"; fi
    if ofs check "$out" >"out/$base.check.log" 2>&1; then ck=sim; else ck=nao; fi
  fi
  motivos=$(grep 'AVISO DE TRADUCAO' "$err" | sed 's/^\[AVISO DE TRADUCAO \([^]]*\)\]: /\1 -- /' | paste -sd ';' -)
  printf '| %s | %s | %s | %s |\n' "$c" "$tr" "$ck" "${motivos:-nenhum}"
done
