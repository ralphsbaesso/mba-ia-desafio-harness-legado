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
