# Tarefa 07 — Gates de arquitetura G4 a G9

Spec: [`07-gates-arquitetura.md`](../../specs/07-gates-arquitetura.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Acrescentar ao comando de gates as regras de camada, fronteira e ciclo.

## O que fazer

1. Instalar dependency-cruiser em `api/` e `web/`, com script npm `depcruise`, configuração versionada (`tsPreCompilationDeps`), um comentário por regra com o ID.
2. Regra própria de ESLint para G5, escrita pela raiz (`process` e `import.meta` fora da config), com identificador distinto das de G2.
3. Coletor do dependency-cruiser; mapa regra → ID explícito.

## Verificação

- `bash kit-gates/verificar.sh . "./scripts/gates.sh" G4` até `G9`: todas `barrada`.
- Cada forma listada no critério de aceite da spec 07 (por regra) é plantada à mão, barrada com o ID e o arquivo certos e removida.
- O legado aparece acusado em G4, G6, G7 e G9 (ainda não corrigido).
