# ADR-017: Prompts versionados

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

O comportamento de um agente depende do texto do prompt. Antes deste ADR o texto morava dentro do código de cada agente (`store-agent.ts`, `seller-agent.ts`, `intent-router.ts`), com um rótulo de versão escrito à mão (`store-agent-v1`) que ninguém conferia: dava para mudar o texto e esquecer de mudar o rótulo, e o log de auditoria passava a dizer que a versão 1 respondeu com um texto que já não era o da versão 1.

## Decision

- Cada prompt vive em `apps/api-tasks/src/prompts/<nome>/vN.ts`, um arquivo por versão, e o `prompt-registry.ts` os lista, com a versão em uso (`current`). **Uma versão publicada nunca é editada**: mudar o prompt é criar a versão seguinte.
- Um **teste de trava** (`prompts.spec.ts` e `prompts.lock.json`) guarda o hash de cada texto publicado. Editar um texto sem criar uma versão nova quebra o teste, e apagar uma versão também.
- O `loadPrompt(nome)` devolve o texto, a versão e um id (`store-agent-v1`). O id vai para **toda entrada do log de auditoria** (`promptVersion`), para o passo de rastreio de **toda chamada ao modelo** e para o resultado de cada execução do agente (`AgentResult.promptVersion`).
- Uma variável de ambiente `PROMPT_VERSION_<NOME>` (por exemplo `PROMPT_VERSION_STORE_AGENT=v1`) fixa uma versão: é o **rollback sem deploy**. Uma versão que não existe derruba a subida, em vez de usar outra em silêncio.
- O texto pode ter lacunas `{{nome}}` preenchidas na execução (o roteador põe as rotas); uma lacuna sem valor dá erro.
- O resto do que o modelo lê continua no código e vale pela versão do release: o protocolo do laço do agente (`agent-loop.ts`) e as descrições das ferramentas.

## Alternatives considered

- **Arquivos `.md` lidos do disco:** mais fácil de editar, mas exigem copiar os arquivos para o `dist` no build, e o `dist/main.js` já mudou de lugar uma vez por causa de arquivos fora do `src`.
- **Prompts no banco de dados:** permitem mudar sem deploy, mas escapam da revisão em pull request e do histórico do Git.
- **Só confiar no rótulo escrito à mão:** é o que falhava.

## Consequences

- Mudar um prompt custa um arquivo novo, uma linha no registro e uma atualização do arquivo de trava, mas o log de auditoria passa a dizer a verdade sobre o texto que respondeu.
- O processo para evoluir um prompt está em [`docs/prompts.md`](../prompts.md). Ele cita o conjunto de avaliação (PBI-38), que **ainda não existe**.
- A trava prova que o texto não mudou; não prova que o texto é bom.
