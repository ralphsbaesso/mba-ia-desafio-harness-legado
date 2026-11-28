# Documentação do Balcão

Índice dos documentos desta pasta. O enunciado do desafio está em [`../ENUNCIADO.md`](../ENUNCIADO.md).

## Especificações

| Documento | Assunto |
|---|---|
| [specs/01-visao-geral.md](specs/01-visao-geral.md) | Escopo, restrições, decisões de projeto e linha de base |
| [specs/02-configuracao-centralizada.md](specs/02-configuracao-centralizada.md) | Ambiente lido só na config, sem endereço fixo no código |
| [specs/03-isolamento-por-copia.md](specs/03-isolamento-por-copia.md) | Identidade, portas, banco, anexos e estado de cada cópia |
| [specs/04-subida.md](specs/04-subida.md) | Comando de subida e seed idempotente |
| [specs/05-derrubada.md](specs/05-derrubada.md) | Comando de derrubada |
| [specs/06-gates-orquestrador.md](specs/06-gates-orquestrador.md) | Comando de gates, formato de saída e regras G1 a G3 |
| [specs/07-gates-arquitetura.md](specs/07-gates-arquitetura.md) | Regras de camada, fronteira e ciclo (G4 a G9) |
| [specs/08-gates-codigo-morto.md](specs/08-gates-codigo-morto.md) | Arquivo, export e dependência sem uso (G10) |
| [specs/09-regras-proprias.md](specs/09-regras-proprias.md) | Regras próprias R1 a R5 e exemplos de violação |
| [specs/10-correcao-do-legado.md](specs/10-correcao-do-legado.md) | Refatoração do código para passar nos gates |
| [specs/11-hook-pre-commit.md](specs/11-hook-pre-commit.md) | Hook do Git com tipo e lint |
| [specs/12-documentacao-para-agentes.md](specs/12-documentacao-para-agentes.md) | `AGENTS.md`, `CLAUDE.md` e detalhe em `docs/` |
| [specs/13-registro-de-incidentes.md](specs/13-registro-de-incidentes.md) | Registro dos erros dos agentes e das mudanças no harness |
| [specs/14-readme.md](specs/14-readme.md) | README para humanos |
| [specs/15-validacao-final.md](specs/15-validacao-final.md) | Fluxo do avaliador de ponta a ponta |

## Outros documentos

| Documento | Assunto |
|---|---|
| [linha-de-base.md](linha-de-base.md) | Resultado da caixa-preta e dores do legado subido pelo README antigo (2026-11-27) |
| [gates.md](gates.md) | Regras G1 a G10 e R1 a R5: invariante, motivação, ferramenta, alcance, como reproduzir e como ler a saída |
| [pontos-em-aberto.md](pontos-em-aberto.md) | Pendências, limites conhecidos e suspeitas para o dono do repositório reavaliar |

## Ordem de execução

As specs são numeradas por assunto. A execução segue: 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 10 → 09 → 11 → 12 → 13 → 14 → 15. As regras dos gates (06 a 08) são escritas antes da correção do código (10), que é guiada pela saída delas; as regras próprias (09) entram com o código já corrigido.

## Tarefas

As tarefas derivadas das specs ficam em `tasks/todo/` enquanto pendentes e vão para `tasks/done/` quando concluídas.
