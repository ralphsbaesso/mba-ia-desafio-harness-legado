# Pontos em aberto

Decisões tomadas durante as tarefas sem previsão explícita na spec, e suspeitas a revisar.

## Tarefa 02 — Configuração centralizada

1. **Leitura de config na importação é transitória.** `api/src/config/` não valida nada na importação, e `services/` e `integrations/` não importam `config/`. Mas, enquanto a composição mora nas rotas, `loadConfig()` ainda é chamada no topo destes módulos:
   - `api/src/http/routes/tickets.ts` (pasta de anexos e modo de IA);
   - `api/src/http/routes/attachments.ts` (pasta de anexos);
   - `api/src/repositories/prisma.ts` (URL do banco e `NODE_ENV`).

   Isso some na tarefa 10 (composição), quando os serviços chegarem prontos de um ponto de composição. `http/middlewares/auth.ts` já lê o segredo dentro de `signToken` e `requireAuth`, não na importação. `loadConfig()` sem argumento é memoizada: uma leitura do `.env` e uma validação por processo.
2. **O `api/.env` opcional só preenche variável que não foi exportada.** Ele é lido de `api/.env` (caminho relativo ao módulo de config, não ao diretório atual) com `util.parseEnv`, e o que já está no ambiente prevalece. Consequência para a subida (specs 03 e 04): ela precisa exportar **todas** as variáveis da cópia (`DATABASE_URL`, `PORT`, `UPLOAD_DIR`, `WEB_ORIGIN` etc.). Se deixar alguma de fora, uma cópia herda o banco ou a pasta de anexos de um `.env` antigo esquecido no disco. `process.loadEnvFile` não foi usado porque a documentação do Node não garante, em todas as versões 22.x, que ele não sobrescreve.
3. **Validação sem mudar o que o legado aceitava:**
   - `AI_MODE`: só o valor exato `openai` liga a OpenAI; qualquer outro (`OpenAI`, `mock`, vazio) é `fake`, sem erro, como no legado.
   - Valor vazio ou só com espaços conta como ausente e usa o padrão (o legado fazia `process.env.X || padrão`; só-espaços passava como valor, o que quebrava porta e intervalo). Isso vale para todas as variáveis, então `JWT_SECRET="  "` agora usa `dev-secret` em vez de um segredo de espaços.
   - `PORT` e `TRIAGE_INTERVAL_MS` não numéricos falham na subida com mensagem que diz o valor recebido e o intervalo esperado (o legado quebrava de forma pior: `listen('abc')` ou `setTimeout(NaN)`).
   - `UPLOAD_DIR` é sempre absoluto (`path.resolve`); relativo resolve a partir do diretório atual do processo. O padrão e os valores absolutos não mudam.
   - `WEB_ORIGIN`: cada item da lista precisa ser uma origem exata (`new URL(item).origin === item`: esquema, host e porta opcional, sem caminho nem barra final), senão a subida falha dizendo qual item. `*` continua aceito, como no legado, que passava a string direto ao `cors`.
4. **Endereço informado pela API** (`publicUrl`) é derivado na config como `http://localhost:<PORT>`, conforme a decisão de host da spec 01; não é uma variável de ambiente.
5. **`vite.config.ts` lê `process.env` com o padrão 5173 escrito ali.** Ele fica fora de `web/src/`, então G5 e R1 não se aplicam; se a spec 09 quiser estender R1 a ele, o padrão precisa ir para outro lugar.
6. **O módulo de config servido pelo Vite contém o literal do padrão** (`|| "http://localhost:4000"`) ao lado do valor em uso (`VITE_API_URL`). A spec 15 pede que o módulo traga o endereço da cópia "como valor em uso", o que se cumpre. Barras finais de `VITE_API_URL` são removidas, para as chamadas não virarem `//api/...`.

## Config: bordas conhecidas e mantidas (QA da tarefa 02)

- `TRIAGE_INTERVAL_MS=0` e valores acima de 2^31-1 são aceitos, como no legado: o timer do Node trata o primeiro como laço contínuo e o segundo como 1 ms. Limitar a faixa mudaria o que o legado aceitava; fica para decisão.
- `WEB_ORIGIN` com `*` misturado a outras origens (`*,http://a`) passa na validação, mas dentro de uma lista o `*` não libera nada. Só `*` sozinho vale como "qualquer origem". A subida nunca gera esse formato.

## Tarefa 03 — Isolamento por cópia (armadilhas para quem vem depois)

1. **A porta do banco muda a cada recriação do container** (`127.0.0.1::5432`). A subida lê `docker compose port db 5432` depois de cada `up --wait` e só então grava `.balcao/env` (uma vez, com as três portas); nunca reaproveita a porta do banco gravada.
2. **`docker compose` sempre com `-p <identidade> -f <raiz>/docker-compose.yml`.** Sem `-p`, o projeto vira o nome da pasta e pode colidir com outra cópia de mesmo nome; sem `-f`, rodar de uma subpasta procura o compose no lugar errado.
3. **O arquivo de ambiente só é lido por `scripts/lib/ambiente.mjs`** (`executar`, `obter`) e pelo `--ambiente` do lançador. Formato `CHAVE=<string JSON>`; não é feito para `source` do bash nem `--env-file`.
4. **`OPENAI_API_KEY` vai vazia e `AI_MODE=fake` fixo.** Exportada vazia, a chave impede que um `api/.env` antigo injete uma (a config só preenche variável ausente). `JWT_SECRET=dev-secret` é igual em todas as cópias: token de uma vale na outra.
5. **Dono da trava é quem chama:** passe `--pid $$` e libere num `trap ... EXIT`. `processo.mjs iniciar/parar` pressupõem a trava nas mãos de quem chama. Leitura inconclusiva do `ps` conta como trava ocupada; pasta `lock` sem dono só é tratada como lixo após 30 s.
6. **Horário de início:** lido com `LC_ALL=C TZ=UTC ps -o lstart=` (sem fixar idioma e fuso, a mesma leitura sai "sex nov 27" ou "Fri Nov 27", e com horas diferentes conforme o `TZ` de quem chama) e comparado como data UTC, com tolerância de 2 s. Falha do `ps` nunca é tratada como "PID inexistente": o encerramento falha e mantém o registro.
7. **Zumbi conta como grupo vivo (não tratado).** Em ambiente sem init que recolha órfãos (container sem `--init`, por exemplo), um líder morto e não recolhido mantém `kill -0` no grupo respondendo; o encerramento esgota o prazo, manda SIGKILL e falha dizendo que o grupo não morre.
8. **README legado e `api/.env.example` ainda falam em `localhost:5432`.** Com o compose novo, `docker compose up -d` sem `-p` sobe o banco em porta aleatória; o passo a passo antigo deixa de funcionar até as tarefas 04 e 17.
9. **asdf:** nesta máquina o `node` é shim do asdf e só funciona dentro de uma pasta com `.tool-versions` (ou com `ASDF_NODEJS_VERSION=22.23.5`). Processos lançados com `cwd` fora da cópia falham com "No version is set for command node". Nos testes, os CLIs são chamados com `process.execPath` por isso.
10. **Testes de `scripts/lib/`:** `node --test scripts/lib/*.test.mjs` (ou `cd scripts/lib && node --test`). No Node 22, `node --test scripts/lib/` não aceita pasta e falha com "Cannot find module".

## Tarefa 04 — Subida

1. **Contrato compartilhado com a derrubada e os gates:** `scripts/lib/comum.sh` (entrar na cópia, `identificar_copia` com `RAIZ`/`ID`/`ESTADO`/`LOGS`, `compose` sempre com `-p "$ID" -f "$RAIZ/docker-compose.yml"`, `garantir_dependencias <pasta> lock|ausente`, `na_api`, `pegar_trava`/`soltar_trava`, `com_progresso`, `info`/`aviso`) e o marcador `<pasta>/node_modules/.balcao-package-lock.json`, gravado em qualquer instalação e apagado antes do `npm ci` (instalação que quebra no meio nunca parece "em dia"). Mudar um deles exige mudar `up.sh`, `down.sh` e `gates.sh` juntos.
2. **Qual cópia sobe:** a que contém o `up.sh` chamado (o script vai para a pasta pai de `scripts/` antes de tudo, também por causa do `node` do asdf), não a do diretório atual.
3. **Sonda de saúde em Node (`scripts/lib/saude.mjs`):** espera 200 com prazo e confere o processo da cópia antes e depois de cada resposta: numa corrida de portas entre cópias, o 200 pode vir da API ou do front de **outra** cópia enquanto o nosso processo ainda carrega e logo morre com `EADDRINUSE`. Por isso a conferência final é só do worker (que não tem porta). O stderr da sonda vai para `.balcao/logs/up-saude.log`.
4. **Porta tomada na corrida (req. 6a):** detectada pelo log do processo que saiu (`EADDRINUSE` na API, `already in use` no Vite com `strictPort`). A subida para os **três** processos (superconjunto do que a spec pede), procura a próxima porta livre a partir da tomada + 1, regrava `.balcao/env` e tenta de novo, até 5 tentativas.
5. **Prazos:** 60 s por serviço na espera de saúde; janela de 2 s no `--aguardar` do lançador; `start_period: 60s` no healthcheck do Postgres, para a primeira inicialização em máquina lenta não gastar as tentativas.
6. **Limpeza em falha ou interrupção:** antes da etapa "encerrar processos anteriores", a limpeza não para nada e a mensagem diz "nada foi alterado". Depois dela, a limpeza usa `processo.mjs parar --todos` (com a trava em mãos, tudo que está registrado foi iniciado por esta execução; isso cobre o processo que acabou de ser lançado quando o Ctrl-C chega durante o `--aguardar`), avisa que a cópia ficou parada e que o container do banco ficou com os dados. Durante a limpeza os sinais são ignorados (`trap '' INT TERM HUP`). O Node volta SIGINT ao padrão mesmo herdando-o ignorado, então um segundo Ctrl-C ainda pode matar o `node` da limpeza; por isso `parar --todos` e a liberação da trava são repetidos até 5 vezes.
7. **Risco residual:** um sinal que mate o `processo.mjs iniciar` entre o `spawn` e a gravação do registro (milissegundos) deixaria o processo sem registro. Fechar isso pede mudar o lançador (ex.: ignorar SIGINT até gravar o registro); fica para decisão.
8. **Interrupção:** `Ctrl-C` atinge o grupo inteiro do terminal e a limpeza roda na hora. Um `SIGTERM` mandado só ao PID do bash espera o comando em primeiro plano terminar (semântica do bash). O PID da subida em andamento está em `.balcao/lock/dono`.
9. **Prisma CLI e `api/.env`:** `prisma generate`/`migrate deploy` carregam `api/.env` por conta própria ("Environment variables loaded from .env"), mas não sobrescrevem variável exportada. Verificado com um `api/.env` apontando para outro banco, porta, anexos e `AI_MODE=openai`.
10. **Seed:** "já aplicada" = `admin@balcao.dev` existe. Duas seeds simultâneas num banco vazio: a segunda esbarra na unicidade (P2002), é desfeita inteira e termina com 0 dizendo "já aplicada por outra execução simultânea", desde que o admin exista. Se alguém apagou o admin e manteve as outras contas, a colisão continua erro e a subida sugere `./scripts/down.sh --purge`.
11. **`core.hooksPath`** que falha vira aviso, não erro.
