# Spec 12 — Documentação para agentes

## Objetivo

Trocar a documentação que mente por um índice curto e verdadeiro, com o detalhe em `docs/`.

## Requisitos

### AGENTS.md

1. Fica na raiz e tem **no máximo 60 linhas** (`wc -l AGENTS.md`).
2. É um índice, com progressive disclosure: diz o essencial e aponta onde está o detalhe. Traz:
   - como subir (`./scripts/up.sh`), derrubar (`./scripts/down.sh`) e rodar os gates (`./scripts/gates.sh`);
   - o que a subida informa e onde ficam os logs da cópia (a pasta `.balcao/` só existe depois da subida; a R4 não a confere);
   - as contas da seed;
   - as regras de camada (quem pode importar quem; onde se lê ambiente; onde vive `openai`; onde se instancia `PrismaClient`);
   - como rodar a caixa-preta contra a cópia: o comando completo, que funciona num clone limpo (`blackbox/` tem dependências próprias, que a subida não instala: `cd blackbox && npm ci && API_URL=<API> npm test`), com o placeholder `<API>` explicado no próprio arquivo;
   - a tabela de onde está o detalhe (`docs/`).
3. Todo comando citado roda e todo caminho citado existe. Isso é vigiado pela regra R4 (spec 09).
4. Não repete o que o gate já impõe com mensagem clara, nem lista passo a passo que o script já faz.

### CLAUDE.md

5. O conteúdo atual sai. O arquivo passa a ter poucas linhas que apontam para o `AGENTS.md` (ex.: importação `@AGENTS.md` mais uma frase).

### Detalhe em docs/

6. `docs/ambiente.md`: como funciona a subida e a derrubada, o isolamento por cópia, a pasta `.balcao/`, as variáveis de ambiente e a solução de problemas.
7. `docs/arquitetura.md`: as camadas da API e do front, o sentido das dependências, onde entra cada tipo de código novo e como os erros de domínio viram respostas HTTP.
8. `docs/gates.md`: cada regra (G1 a G10 e R1 a R4), a ferramenta, a configuração e como reproduzir uma violação (criado na spec 09 e revisado aqui).
9. `docs/INDEX.md` lista todos os documentos de `docs/`, com uma linha de descrição cada.
10. Nenhum documento cita comando, porta fixa ou caminho que não exista. As afirmações do `CLAUDE.md` legado só são aproveitadas depois de conferidas contra o repositório.

## Critérios de aceite

- `wc -l AGENTS.md` dá no máximo 60.
- Cada comando do `AGENTS.md` foi executado e cada caminho existe (`./scripts/gates.sh` passa na R4).
- `CLAUDE.md` aponta para o `AGENTS.md` e não traz mais regra própria.
- Um agente novo, lendo só o `AGENTS.md`, consegue subir o ambiente, rodar os gates e saber em que pasta entra uma rota, um serviço ou um repositório.
