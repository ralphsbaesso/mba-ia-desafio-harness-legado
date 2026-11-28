# Spec 14 — README para humanos

## Objetivo

Reescrever o `README.md` para quem vai rodar e avaliar o projeto, com as seções pedidas no entregável.

## Requisitos

O README traz, nesta ordem:

1. **Apresentação:** o que é o Balcão, em um parágrafo, e as partes do repositório.
2. **Como rodar:**
   - pré-requisitos (Linux ou macOS, Docker com `docker compose`, Git, Node.js >= 22);
   - os comandos de subir (`./scripts/up.sh`), derrubar (`./scripts/down.sh`, com `--purge`) e gates (`./scripts/gates.sh`);
   - o que a subida informa (endereço da API, endereço do front, banco e pasta de anexos da cópia), com um exemplo de saída;
   - como rodar duas cópias (worktrees) ao mesmo tempo;
   - como rodar a suíte caixa-preta contra uma cópia (comando completo, com o `npm ci` de `blackbox/`).
3. **Contas da seed:** a tabela com papel, e-mail e senha.
4. **Gates:** tabela com as regras G1 a G10 e R1 a R5, a ferramenta de cada uma, e, para cada regra própria, a motivação e como aplicar o exemplo de violação (`./scripts/violacao.sh <ID> aplicar`, rodar os gates, `desfazer`). Inclui como rodar o `kit-gates/` e o que o hook de pre-commit faz.
5. **Decisões:**
   - como as cópias foram isoladas (identidade, portas, Postgres por cópia, anexos, worker, front ↔ API);
   - como as violações que já existiam foram corrigidas (por regra, em poucas linhas);
   - o que mudou na documentação para agentes (`AGENTS.md`, `CLAUDE.md`, `docs/`).
6. **Registro de incidentes:** link para `docs/incidentes.md`.
7. **Sobre este repositório** (última seção): descrição breve de que é a entrega de um desafio de curso (MBA em Engenharia de Software com IA, desafio de Harness Engineering) e o link para a documentação em `docs/INDEX.md`.

Regras:

- Todo comando do README foi executado como está escrito.
- Nada do README legado que deixou de valer permanece (seis passos, três terminais, portas fixas, `kill -9`, seed que falha na segunda vez, anexos em `/tmp`).
- O README não duplica o detalhe de `docs/`: resume e aponta.

## Critérios de aceite

- As seções Como rodar, Contas da seed, Gates, Decisões e o link para o registro de incidentes estão presentes.
- A última seção descreve o desafio e aponta para `docs/INDEX.md`.
- Seguindo só o README, num clone novo, uma pessoa sobe, usa, roda os gates, aplica as violações de exemplo e derruba.
