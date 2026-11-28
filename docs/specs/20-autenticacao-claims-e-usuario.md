# Spec 20 — Autenticação: claims conferidas e usuário existente

## Objetivo

Corrigir duas suspeitas de segurança do legado. É uma **exceção decidida pelo dono** à regra "o que existe na API não muda": muda a resposta em casos de erro.

## Requisitos

1. `requireAuth` só aceita token cujo payload traga `sub` (string não vazia) e `role` (um dos papéis de `api/src/domain/`). Caso contrário: `401` com `{ "error": "unauthorized", "message": "Token inválido" }`, a mesma resposta já usada para token inválido.
2. `requireAuth` confere que o usuário do `sub` ainda existe. Se não existe: a mesma resposta `401` do item 1.
3. **Falha de banco** nessa consulta não vira 401 nem derruba o processo: o middleware separa o erro do `jwt.verify` (401) do erro da consulta, que segue por `next(err)` para o tratador central (500 `internal_error`). O Express 4 não captura rejeição de middleware assíncrono: a captura é explícita.
4. **Camadas:** o middleware não importa repositório nem `@prisma/client`. A conferência chega como função injetada pela composição (`createAuth(jwtSecret, userExists)`, com `userExists(id): Promise<boolean>` vinda de um serviço).
5. **O que muda, e só isto:**
   - token com claims inválidas: antes passava; agora 401;
   - token de usuário apagado nas rotas autenticadas: antes 500 ou 200 vazio; agora 401;
   - em `/api/auth/me` com usuário apagado, a mensagem passa de "Usuário não encontrado" para "Token inválido" (status e código `unauthorized` iguais).
   Nenhum outro status, corpo ou código muda. A caixa-preta segue com 51 de 51.
6. **Custo e limite aceitos:** uma consulta ao banco por requisição autenticada; o papel continua vindo do token (um papel alterado no banco só vale no próximo login; não há rota que altere papel).
7. Testes novos, pelo `app` do Express (não a função isolada): token sem `sub`, sem `role`, com `role` desconhecido, de usuário apagado (401 nos quatro), e consulta que rejeita (500, processo de pé).
8. A mudança é anotada em `docs/pontos-em-aberto.md` (subseção "Mudanças de comportamento decididas pelo dono", com data, o que mudou e o teste) e os itens "O token de um usuário apagado continua aceito por `requireAuth`" e "`requireAuth` não confere o formato das claims do JWT" das suspeitas saem da lista. `docs/arquitetura.md` descreve a conferência.

## Critérios de aceite

- Unitários e gates passam; caixa-preta 51 de 51 com a cópia no ar.
- Com a cópia no ar: token assinado com o segredo e sem `role` recebe 401; token de usuário apagado recebe 401 em `GET /api/tickets`.
