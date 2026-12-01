# Como evoluir um prompt

**Última atualização: 2026-12-01 (PBI-22).** O sistema, o registro e a trava estão no [ADR-017](adr/ADR-017-versioned-prompts.md). Este documento é o passo a passo para mudar um prompt.

## Onde estão

`apps/api-tasks/src/prompts/`: um arquivo por versão (`store-agent/v1.ts`, `seller-agent/v1.ts`, `router/v1.ts`), o `prompt-registry.ts` e o `prompts.lock.json`. Hoje existem três prompts: `store_agent` (o chat da loja), `seller_agent` (o assistente do painel) e `router` (o roteador de intenções).

## Passo a passo

1. **Não edite a versão publicada.** Copie o arquivo para a versão seguinte (`v1.ts` → `v2.ts`) e mude o texto na cópia.
2. **Escreva o changelog** da versão nova: o que mudou em relação à anterior e por quê (é obrigatório; o teste confere que não está vazio).
3. **Registre a versão** no `prompt-registry.ts` (o objeto `versions` do prompt) e troque o `current` para ela.
4. **Atualize a trava:** `UPDATE_PROMPT_LOCK=1 pnpm --filter @orbit/api-tasks test prompts` reescreve o `prompts.lock.json` com o hash da versão nova. Leia o diff do arquivo: só deve aparecer uma linha nova; se uma linha antiga mudou, você editou uma versão publicada.
5. **Rode os testes** do pacote (`pnpm --filter @orbit/api-tasks test`), que incluem os dos agentes.
6. **Rode a avaliação do prompt.** O conjunto de avaliação (PBI-38) é o lugar certo para provar que a versão nova não piorou, em especial nos casos maliciosos e de injeção de prompt. **Ele ainda não existe**: até lá, confira a mudança à mão com as perguntas que motivaram a mudança e com algumas que não deviam mudar, e diga no pull request o que foi e o que não foi conferido.
7. **Abra o pull request** com o diff do prompt à vista, o changelog e o resultado das conferências.

## Voltar atrás sem deploy

Defina `PROMPT_VERSION_STORE_AGENT=v1` (ou `PROMPT_VERSION_SELLER_AGENT`, `PROMPT_VERSION_ROUTER`) no ambiente da API e reinicie: a versão fixada vale no lugar da atual. Uma versão que não existe derruba a subida. Depois de resolvido, tire a variável.

## O que o log mostra

Cada entrada do log de auditoria e cada passo de rastreio de uma chamada ao modelo traz o id da versão (por exemplo `store-agent-v1`), e o resultado da execução do agente também. Com isso, qualquer resposta pode ser ligada ao texto que a gerou.

## O que a trava não faz

Ela garante que o texto de uma versão não muda em silêncio. Não garante que o texto é bom, nem cobre o protocolo do laço do agente e as descrições das ferramentas, que ficam no código.
