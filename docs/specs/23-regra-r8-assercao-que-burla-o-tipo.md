# Spec 23 — Regra própria R8: sem asserção que burla o compilador

## Objetivo

Fechar a falta apontada em `docs/incidentes.md` ("`as never` em teste"): nenhum gate acusa a asserção de tipo que cala o compilador. Decisão do dono (2026-11-29).

## Requisitos

1. **Alcance:** todo arquivo que o lint de `api/` e de `web/` já cobre (código, testes, configs), sem exceção de pasta.
2. **Levantamento:** `git grep -nE "as never|as unknown as"` em `api` e `web`. No HEAD `61b135b`: nenhum `as never`; cinco `as unknown as`, todos em teste da API.
3. **Violação:** asserção para `never` (`x as never`, `<never>x`, `x as T & never`) e dupla asserção por `unknown` ou lista de `unknown` (`x as unknown as T`, `<T><unknown>x`, `[x] as unknown[] as T[]`), com parênteses, `satisfies`, `!` ou vírgula entre as duas.
4. **Não é violação e limites declarados:** em [`docs/gates.md#r8`](../gates.md#r8). `as any` já é G2 (`no-explicit-any`): a R8 não o duplica.
5. A regra é do plugin local de lint (`scripts/gates/plugin-eslint.mjs`), mapeada para `R8` e incluída no `--rapido`. Saída: `R8 <arquivo>`.
6. **Código atual:** as cinco ocorrências são corrigidas com o tipo de verdade (serviço real sobre repositório falso completo, subclasse do serviço, app Express de verdade), sem supressão e sem mudar o que o teste confere. Código de produção não muda.
7. Exemplo de violação aplicável em `gates/violacoes/R8-*/` (arquivo novo), usado por `./scripts/violacao.sh R8 aplicar|desfazer`.
8. Testes do plugin: cada forma do requisito 3 e o que não é violação, nos dois projetos, em teste, `.tsx` e config.
9. `docs/gates.md` (tabela, modo rápido, hook, exemplos, seção `r8`), `README.md`, `.githooks/pre-commit`, `docs/arquitetura.md` e `docs/INDEX.md` são atualizados; `AGENTS.md` não (60 linhas, não lista as regras). `docs/incidentes.md` fica para commit posterior do dono.

## Critérios de aceite

- `./scripts/gates.sh` e `--rapido` passam no código corrigido; com o exemplo aplicado, saem com código diferente de zero e listam `R8 <arquivo>`; depois do `desfazer`, o `git status` é o de antes.
- Testes de `scripts/` e unitários da API passam; `bash kit-gates/verificar.sh . "./scripts/gates.sh"` continua com código 0.
