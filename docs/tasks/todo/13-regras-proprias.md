# Tarefa 13 — Regras próprias R1 a R4

Spec: [`09-regras-proprias.md`](../../specs/09-regras-proprias.md) · Protocolo: [`PROTOCOLO.md`](../PROTOCOLO.md)

## Objetivo

Acrescentar as quatro regras próprias aos gates, com exemplos de violação versionados e documentação.

## O que fazer

1. R1 e R2 como regras de lint com identificador próprio; R3 por busca independente do lint; R4 por verificador Node determinístico.
2. `AGENTS.md` inicial na raiz (curto e verdadeiro).
3. `gates/violacoes/` com um exemplo por regra e `scripts/violacao.sh <ID> aplicar|desfazer`.
4. `docs/gates.md` com G1 a G10 e R1 a R4; entrada no `docs/INDEX.md`.

## Verificação

- Para cada regra: `./scripts/violacao.sh <ID> aplicar && ./scripts/gates.sh` falha com a linha `<ID> <arquivo>`; `desfazer` deixa `git status` limpo.
- Uma variação de cada exemplo também é barrada.
- `./scripts/gates.sh` com código 0 antes da subida, com a cópia no ar e depois de `down --purge`.
- `bash kit-gates/verificar.sh . "./scripts/gates.sh"` com código 0.

## Notas vindas do QA das tarefas anteriores

- **Fronteira da composição.** `api/src/composition.ts` é o único arquivo de `api/src/` que pode juntar repositórios concretos e serviços, e nenhum gate vigia a fronteira dele (pode importar `http/`, `express` ou receber regra de negócio sem ser acusado). Incluir nas regras próprias: a composição não importa `http/`, `express`, `multer`, `openai` nem `jobs/`, e só `main.ts` e `jobs/` importam a composição. Pode ser parte da R2 ou uma regra nova, com exemplo de violação.
- **Poda do `docs/pontos-em-aberto.md`.** O arquivo acumulou decisões já implementadas. Ao escrever `docs/gates.md`, mover para ele o que é decisão ou limite de gate e deixar em pontos em aberto só o que tem ação futura ou depende do dono do repositório.
- **Integrações só pela composição.** Depois da correção, nenhum serviço nem o domínio importa `api/src/integrations/`: a integração chega por função injetada. Hoje isso vale só por convenção (G7 vigia o pacote `openai`, não o caminho). Incluir na regra de fronteira: `services/` e `domain/` não importam `integrations/`.
- **Erro de borda em rota.** Sem `HttpError`, o caminho para uma rota sinalizar erro é lançar `DomainError`; `res.status(>= 400)` solto numa rota faria o formato `{error, message}` divergir. Documentar em `docs/arquitetura.md` (tarefa 15) e avaliar se vale regra.
