# Spec 18 — Regra própria R6: erro em rota só por DomainError

## Objetivo

Transformar em gate a convenção de `docs/arquitetura.md`: rota não monta resposta de erro à mão.

## Requisitos

1. **Alcance:** arquivos de `api/src/http/routes/`. Fora dali a regra não se aplica (o middleware de autenticação e o tratador de erros respondem por conta própria).
2. **Alvo:** o objeto de resposta do handler, identificado pela posição e não pelo nome: o segundo parâmetro de função passada a `router.<verbo>`/`router.use` (direto ou por dentro de `asyncHandler(...)`), e qualquer variável que receba esse parâmetro (`const r = res`).
3. **Violação**, sobre esse objeto:
   - `.status(x)`, `.sendStatus(x)` ou `.writeHead(x)` em que `x` não é literal numérico menor que 400 (variável, constante, ternário e expressão contam como violação: o status de sucesso é escrito como literal);
   - acesso por colchete equivalente (`res['status'](x)`), chamada opcional (`res.status?.(x)`) e através de `as`;
   - atribuição a `.statusCode`;
   - desestruturação que extraia `status`, `sendStatus`, `writeHead` ou `statusCode`.
4. **Limites declarados** em `docs/gates.md#r6` (fora da regra): `res.json` com corpo de erro e status 200; `next(err)` com erro que não é `DomainError` (vira 500 no tratador central); helper de erro escrito fora de `routes/`.
5. A regra é do plugin local de lint (`scripts/gates/plugin-eslint.mjs`), mapeada para `R6` e incluída no `--rapido`. Saída: `R6 <arquivo>`.
6. **Código atual:** `api/src/http/routes/health.ts` responde `503` com `{ error: 'db_unavailable', message: 'Banco de dados não responde' }` à mão e viola a regra. Correção: `db_unavailable` entra em `DomainErrorCode` (`api/src/domain/errors.ts`) e no mapa de `api/src/http/errors.ts` com 503; a rota passa a lançar `DomainError` por `asyncHandler`; status e corpo ficam idênticos. Teste novo cobre o 503 com o corpo exato (a caixa-preta só cobre o 200). O código novo é anotado em `docs/pontos-em-aberto.md` ("Acréscimos à API": mudança interna, resposta idêntica).
7. Exemplo de violação aplicável em `gates/violacoes/R6-*/`, usado por `./scripts/violacao.sh R6 aplicar|desfazer`.
8. Testes do plugin: um caso por forma do requisito 3 (literal 400+, variável, ternário, `sendStatus`, `writeHead`, colchete, `statusCode =`, alias, parâmetro com outro nome como `reply`, desestruturação, encadeamento `res.status(404).json(...)`) e os que não violam (`res.status(201)`, `res.status(204).end()`, `res.json(...)`, mesmo código fora de `routes/`).
9. `docs/gates.md` (seção `r6`, mesmo formato das outras), `docs/arquitetura.md` e `README.md` (tabela e motivação) são atualizados; `AGENTS.md` só se já listar as regras. O item "Erro de borda em rota" de "Gates" sai de `docs/pontos-em-aberto.md`.

## Critérios de aceite

- `./scripts/gates.sh` passa no código corrigido; com o exemplo aplicado, sai com código diferente de zero e lista `R6 <arquivo>`.
- `bash kit-gates/verificar.sh . "./scripts/gates.sh"` continua com código 0 e a caixa-preta com 51 de 51.
