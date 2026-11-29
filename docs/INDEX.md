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
| [specs/16-lancador-sinal-e-zumbi.md](specs/16-lancador-sinal-e-zumbi.md) | Lançador: sinal antes do registro e processo zumbi |
| [specs/17-aviso-do-shell.md](specs/17-aviso-do-shell.md) | Aviso do zsh no `AGENTS.md` |
| [specs/18-regra-r6-erro-em-rota.md](specs/18-regra-r6-erro-em-rota.md) | Regra R6: erro em rota só por `DomainError` |
| [specs/19-regra-r7-registro-de-incidentes.md](specs/19-regra-r7-registro-de-incidentes.md) | Regra R7: registro de incidentes conferido nos gates |
| [specs/20-autenticacao-claims-e-usuario.md](specs/20-autenticacao-claims-e-usuario.md) | `requireAuth` confere claims e existência do usuário |
| [specs/21-teste-de-contrato-do-front.md](specs/21-teste-de-contrato-do-front.md) | Tipos do front conferidos contra as respostas da API |
| [specs/22-revalidacao-e-publicacao.md](specs/22-revalidacao-e-publicacao.md) | Cenários pendentes, pontos em aberto decididos e envio ao fork |
| [specs/23-regra-r8-assercao-que-burla-o-tipo.md](specs/23-regra-r8-assercao-que-burla-o-tipo.md) | Regra R8: sem asserção que burla o compilador (`as never`, `as unknown as T`) |

## Documentos de trabalho

| Documento | Assunto |
|---|---|
| [ambiente.md](ambiente.md) | Subida e derrubada, isolamento por cópia, `.balcao/`, variáveis de ambiente, duas cópias, caixa-preta, teste de contrato do front e testes, solução de problemas |
| [arquitetura.md](arquitetura.md) | Camadas da API e do front, sentido das dependências, onde entra cada tipo de código novo, erros de domínio → HTTP, worker, decisões |
| [gates.md](gates.md) | Regras G1 a G10 e R1 a R8: invariante, motivação, ferramenta, alcance, como reproduzir e como ler a saída; hook de pre-commit |
| [incidentes.md](incidentes.md) | Erros reais dos agentes, a mudança no harness que barra cada um e o hash do commit dela |
| [pontos-em-aberto.md](pontos-em-aberto.md) | Pendências de decisão (nenhuma em 2026-11-28), os limites que o dono aceitou e o que mudou na API |
| [linha-de-base.md](linha-de-base.md) | Resultado da caixa-preta e dores do legado subido pelo README antigo (2026-11-27) |
| [auditoria-claude-md.md](auditoria-claude-md.md) | Cada afirmação do `CLAUDE.md` legado conferida contra o repositório: o que era verdade, o que mentia e para onde foi |
| [validacao-final.md](validacao-final.md) | Os onze passos do fluxo do avaliador num clone novo: comando, evidência e resultado de cada um (2026-11-28); revalidação depois dos ajustes (caminho com espaço e acento, `core.hooksPath` global, Node fora do asdf, fluxo de novo); conferência a partir do fork depois do envio |

A porta de entrada para agentes é o [`AGENTS.md`](../AGENTS.md) da raiz, que aponta para cá; para
humanos (rodar, gates, decisões), o [`README.md`](../README.md), que resume estes documentos e também
aponta para cá.

## Ordem de execução

As specs são numeradas por assunto. A execução segue: 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 10 → 09 → 11 → 12 → 13 → 14 → 15. As regras dos gates (06 a 08) são escritas antes da correção do código (10), que é guiada pela saída delas; as regras próprias (09) entram com o código já corrigido.

## Tarefas

Derivadas das specs, executadas pelo protocolo [tasks/PROTOCOLO.md](tasks/PROTOCOLO.md). Cada uma fica em `tasks/todo/` enquanto pendente e vai para `tasks/done/` quando concluída (por isso não há link para o arquivo).

| Tarefa | Assunto |
|---|---|
| 01 linha de base | Subir o legado pelo README e registrar a caixa-preta |
| 02 configuração centralizada | Ambiente lido só na config |
| 03 isolamento por cópia | Identidade, portas, banco e anexos por cópia |
| 04 subida | `scripts/up.sh` e seed idempotente |
| 05 derrubada | `scripts/down.sh` |
| 06 gates orquestrador | `scripts/gates.sh` e G1 a G3 |
| 07 gates arquitetura | G4 a G9 |
| 08 gates código morto | G10 |
| 09 correção: erros de domínio | `DomainError` único e mapa de status |
| 10 correção: composição | Composição fora de `http/`, rotas como fábricas |
| 11 correção: IA e ciclo | Integração injetada, ciclo desfeito |
| 12 correção: tipos, lint e código morto | Fim do `any` e do código sem uso |
| 13 regras próprias | R1 a R5 e exemplos de violação |
| 14 hook de pre-commit | Tipos e lint antes de cada commit |
| 15 documentação para agentes | `AGENTS.md`, `CLAUDE.md`, `ambiente.md`, `arquitetura.md`, auditoria |
| 16 registro de incidentes | Erros dos agentes e as mudanças no harness |
| 17 README | README para humanos |
| 18 validação final | Fluxo do avaliador de ponta a ponta |
| 19 lançador: sinal e zumbi | Spec 16 |
| 20 aviso do shell | Spec 17 (dois commits: aviso, depois o incidente) |
| 21 regra R6 | Spec 18 |
| 22 regra R7 | Spec 19 |
| 23 autenticação | Spec 20 |
| 24 teste de contrato do front | Spec 21 |
| 25 revalidação e publicação | Spec 22 |
| 26 regra R8 | Spec 23 |

As specs 16 a 22 vêm das decisões do dono sobre os pontos em aberto (2026-11-28). Execução: 19 → 21 → 22 → 20 → 23 → 24 → 25 (a R7 entra antes do incidente do zsh, que já nasce conferido por ela); uma por vez, porque todas tocam `pontos-em-aberto.md` ou `incidentes.md`.

A spec 23 (tarefa 26) vem da decisão do dono de 2026-11-29: a barreira que o registro de incidentes dizia faltar contra `as never` em teste.
