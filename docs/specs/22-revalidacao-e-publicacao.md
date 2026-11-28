# Spec 22 — Revalidação e publicação

## Objetivo

Fechar a entrega depois dos ajustes das specs 16 a 21: cenários que não tinham sido verificados, pendências decididas pelo dono e envio ao fork.

## Requisitos

1. Em clone novo do `HEAD`, validar e registrar em `docs/validacao-final.md`:
   - subida, gates e derrubada numa pasta com espaço e acento no caminho;
   - subida e hook com um `core.hooksPath` global configurado (simulado por `GIT_CONFIG_GLOBAL`, sem tocar na configuração real);
   - Node 22 fora do asdf no `PATH`, e asdf sem a versão do `.tool-versions`; se a máquina não tiver um Node 22 de outra origem, o cenário fica como limite aceito, sem instalar nada;
   - passos 5, 6 e 7 do fluxo do avaliador de novo (gates, kit, R1 a R7, hook), e a caixa-preta.
2. `docs/pontos-em-aberto.md` reflete as decisões do dono: itens aceitos vão para uma seção "Limites aceitos" (uma linha cada); itens resolvidos saem; macOS, navegador real e modo `openai` ficam como aceitos.
3. Depois do commit final e da aprovação do QA: conferir com `git remote -v` que `origin` é o fork do dono (não o repositório base do curso); `git fetch origin`; `git push origin main` (autorizado pelo dono), sem `--force` e sem reescrever histórico; `git fetch origin` de novo e `git log origin/main..HEAD` vazio.
4. Passo 1 do fluxo repetido a partir de um clone da URL do fork, e os hashes de `docs/incidentes.md` conferidos nesse clone. O resultado entra em `docs/validacao-final.md` num commit seguinte, também enviado.
5. Um clone raso do fork (`--depth 1`) roda `./scripts/gates.sh` e mostra o aviso da R7 sem reprovar.
6. Nada no ar ao final, inclusive as cópias clonadas do fork.

## Critérios de aceite

- `docs/validacao-final.md` traz os cenários novos e a conferência a partir do fork.
- `git status` limpo e `git log origin/main..HEAD` vazio.
