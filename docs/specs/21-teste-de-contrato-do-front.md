# Spec 21 — Teste de contrato dos tipos do front

## Objetivo

Acusar quando os tipos do contrato HTTP escritos no front (`web/src/api/`) divergem do que a API responde.

## Requisitos

1. **Desenho:** um script Node em `scripts/contrato-front/` que:
   - chama a API de uma cópia no ar (`API_URL`), com as contas da seed, e produz as respostas reais: login, `/me`, criação de chamado, resposta ao chamado, anexo, listagem, detalhe (com resposta e anexo já criados, para os arrays não virem vazios) e stats;
   - gera, numa pasta temporária fora do versionamento, um arquivo `.ts` que importa **só tipos** de `web/src/api/` e atribui cada resposta (como literal) ao tipo correspondente;
   - roda o `tsc --noEmit` que já existe em `web/node_modules` sobre esse arquivo e devolve o código de saída, mostrando o erro do compilador (que aponta o campo).
2. Sem parser de tipos próprio e sem biblioteca nova. `web/` não importa `api/` nem o contrário (G8).
3. Falha quando o tipo declara campo que a resposta não traz, ou com tipo primitivo diferente. Campo a mais na resposta não é falha (limite declarado).
4. No front, só o necessário para os tipos serem importáveis (por exemplo, exportar o tipo da resposta do login); nenhum comportamento muda, e o G10 continua passando.
5. O teste cria dados na cópia (chamado, resposta, anexo), como a caixa-preta. Não é coletado por nenhum gate sem ambiente. O comando fica em `docs/ambiente.md`.
6. O item "Os tipos do contrato HTTP no front" das suspeitas sai de `docs/pontos-em-aberto.md`.

## Critérios de aceite

- Com a cópia no ar, o script sai com 0; trocando o tipo de um campo em `web/src/api/`, sai com código diferente de zero e o erro cita o campo.
- `./scripts/gates.sh` passa.
