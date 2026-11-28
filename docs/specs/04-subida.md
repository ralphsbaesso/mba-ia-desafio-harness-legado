# Spec 04 — Comando de subida e seed idempotente

## Objetivo

Um único comando, `./scripts/up.sh`, deixa API, worker e front no ar a partir de um clone limpo, com banco migrado e seed carregada, e pode ser repetido à vontade.

## Requisitos do comando

1. Roda de qualquer diretório dentro da cópia e não pede nenhum passo anterior (nem `npm install`, nem `.env`).
2. Confere os pré-requisitos (Docker em execução com `docker compose`, Node >= 22) e falha com mensagem clara, dizendo o que falta.
3. Etapas, na ordem:
   1. resolve a identidade, pega a trava da cópia, **encerra os processos da própria cópia que ainda estiverem no ar** (pelo estado) e só então resolve as portas da API e do front (spec 03), partindo das gravadas no arquivo de ambiente anterior, se houver; nessa ordem, a sonda não confunde a API e o front antigos da cópia com porta ocupada, e as portas se mantêm;
   2. ativa o hook do Git (`core.hooksPath`, spec 11);
   3. instala dependências de `api/` e `web/` com `npm ci` quando `node_modules` não existe ou quando o `package-lock.json` mudou desde a última instalação (cópia do lock guardada em `node_modules/`);
   4. sobe o Postgres da cópia e espera o `healthcheck` dele (`docker compose -p <identidade> -f <raiz>/docker-compose.yml up -d --wait`); lê a porta alocada e **grava o arquivo de ambiente uma única vez**, já completo (o arquivo nunca fica em disco pela metade; a porta do banco é relida a cada subida, porque muda quando o container é recriado);
   5. gera o Prisma Client, aplica as migrations (`prisma migrate deploy`) e roda a seed;
   6. inicia API, worker e front em segundo plano, pelo lançador da spec 03, com o ambiente da cópia exportado e log em `.balcao/logs/`;
   7. espera a saúde: `GET /api/health` da API responde 200 e o front responde na sua porta; confere que o processo do worker continua vivo.
4. Se alguma etapa falha, o comando sai com código diferente de zero, mostra o fim do log relevante e não deixa processo órfão da tentativa.
5. Ao final, imprime um resumo com: endereço da API, endereço do front, banco (URL de conexão) e pasta de anexos da cópia, além de onde ficam os logs e como derrubar.
6. **Repetível:** rodar de novo sem derrubar termina sem erro. Os processos da própria cópia são **sempre reiniciados** (nunca reaproveitados com ambiente velho, nunca duplicados), o banco e os anexos são preservados e as portas da API e do front continuam as mesmas. A espera de saúde tem prazo (ex.: 60 s por serviço); estourado o prazo, vale o requisito 4.
6a. **Porta tomada na corrida:** se API ou front morrerem ao iniciar por porta ocupada, a subida escolhe outra porta, regrava o arquivo de ambiente e reinicia também o processo que depende do endereço trocado (o front depende da porta da API; a API, da origem do front), com limite de tentativas.
7. O terminal é devolvido ao final; nada depende de manter o terminal aberto.
8. A IA sobe em modo fake, sem chave.

## Seed idempotente

9. `api/prisma/seed.ts` pode rodar quantas vezes for preciso no mesmo banco: não falha com "Unique constraint failed" e não duplica usuários, chamados nem respostas. **Estratégia:** sem mudar o schema. Tudo roda numa transação; se a conta `admin@balcao.dev` já existe, a seed termina sem tocar em nada (não regrava senha, não devolve chamado triado para `pending`); se não existe, cria tudo como hoje. Como é transacional, não existe seed pela metade.
10. As três contas (`admin@balcao.dev`, `agente@balcao.dev`, `cliente@balcao.dev`) continuam com as mesmas senhas, nomes e papéis. Rodar a seed de novo não apaga dados criados depois (chamados, usuários registrados).
11. Num banco vazio, o resultado da seed é o mesmo de hoje (três usuários, três chamados, três respostas).

## Fora de escopo

Derrubada (spec 05). Testes de integração e o banco `balcao_test`.

## Critérios de aceite

- Num clone novo em pasta nova, `./scripts/up.sh` termina com código 0 e o resumo; `GET <API>/api/health` responde 200 e o login das três contas funciona.
- Segunda execução seguida: código 0, mesmas portas, um só processo de API, um de worker e um de front; a tabela de usuários continua com as mesmas três contas da seed, e os chamados da seed já triados continuam triados.
- Depois de `./scripts/down.sh --purge`, dez ciclos seguidos de subida e purge terminam sem erro (a espera do banco não é intermitente).
- Com um `api/.env` antigo apontando para outro banco, a subida usa o banco da cópia.
- Um chamado "Fatura em dobro, urgente" criado pela API é triado em até 15 segundos.
- A suíte `blackbox/` passa com `API_URL` apontando para a API informada.
