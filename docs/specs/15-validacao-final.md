# Spec 15 — Validação final

## Objetivo

Provar a entrega executando, de ponta a ponta, o fluxo público do avaliador descrito em `ENUNCIADO.md`, em pastas novas, fora da pasta de desenvolvimento.

## Requisitos

1. A validação parte de um **clone novo** do repositório local (`git clone <repo> copia-a`) numa pasta temporária vazia, para não herdar `node_modules`, `.env` nem `.balcao/`.
2. Os onze passos do fluxo são executados na ordem:
   1. subida da `copia-a`, duas vezes seguidas; login do cliente da seed;
   2. `git worktree add ../copia-b` e subida da `copia-b`, com portas, banco e anexos diferentes;
   3. chamado "Fatura em dobro, urgente" na `copia-a`, triado em até 15 s como Financeiro / Urgente; anexo `.txt` presente só na pasta de anexos da `copia-a`; a `copia-b` não lista o chamado e tria os próprios;
   4. suíte `blackbox/` do repositório base (clonada de `https://github.com/devfullcycle/mba-ia-desafio-harness-legado`) contra as duas cópias;
   5. `./scripts/gates.sh` passa; `bash kit-gates/verificar.sh . "./scripts/gates.sh"` termina com código 0; violações extras, escritas à mão com outros nomes e outras formas, são barradas (pelo menos uma por regra, G1 a G10);
   6. os exemplos das regras próprias (R1 a R5) fazem os gates falhar;
   7. o hook bloqueia o commit com erro de tipo e o commit com variável sem uso;
   8. a busca por supressões não encontra nada, e nenhuma configuração exclui arquivo de `api/src/` ou `web/src/`;
   9. derrubar a `copia-b` não afeta a `copia-a`; a `copia-b` sobe de novo; as duas são derrubadas;
   10. `AGENTS.md` com no máximo 60 linhas, `CLAUDE.md` apontando para ele, comandos e caminhos conferidos, hashes do registro de incidentes conferidos com `git show --stat`, seções do README conferidas;
   11. `ls -d` das pastas e entradas fixas.
3. Os passos feitos "pelo front" são verificados, sem navegador, por três checagens em cada cópia:
   - **o que o front serve:** o módulo de config servido pelo Vite (`GET <front>/src/config/...`) traz o endereço da API da própria cópia como valor em uso, e nenhum outro módulo servido de `web/src` contém endereço de API escrito à mão;
   - **CORS de verdade:** preflight `OPTIONS` em `/api/auth/login` e em `/api/tickets/<id>/attachments`, com `Origin` do front da cópia e `Access-Control-Request-Headers: authorization,content-type`, conferindo `Access-Control-Allow-Origin`; repetido com `Origin` em `http://localhost:<porta>` e em `http://127.0.0.1:<porta>`;
   - **o fluxo:** login, criação do chamado, triagem e envio do anexo em `multipart`, pelas mesmas chamadas que o front faz.
   A ausência de teste com navegador real fica registrada em `docs/pontos-em-aberto.md`.
3a. O hash de cada incidente é conferido no clone (`git cat-file -e <hash>` e `git show --stat <hash>`).
3b. `git status --porcelain` é conferido vazio depois da subida, dos gates e da derrubada.
4. O resultado de cada passo (comando, evidência resumida, passou ou falhou) fica em `docs/validacao-final.md`.
5. Qualquer passo que falhe volta para a tarefa de origem, é corrigido e o fluxo é repetido a partir dele.
5a. **Publicação.** O avaliador clona o fork público, não a pasta local. A validação confere o que falta enviar (`git status` limpo e `git log origin/main..HEAD`) e registra o resultado em `docs/pontos-em-aberto.md`. O envio (`git push`) é decisão do dono do repositório e não é feito pela validação; enquanto houver commit não enviado, os hashes do registro de incidentes não existem no fork.
6. Ao final, nenhuma cópia de validação fica no ar: processos encerrados, containers e volumes removidos, worktree e pastas temporárias apagadas.

## Critérios de aceite

- `docs/validacao-final.md` mostra os onze passos passando.
- `docker ps` não mostra container da validação e as pastas temporárias não existem mais.
- Pendências e dúvidas que sobraram estão em `docs/pontos-em-aberto.md`.
