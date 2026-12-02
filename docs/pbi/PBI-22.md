# PBI-22: Prompts versionados

Pull request: `pbi/22-versioned-prompts` → `staging`. Decisão no [ADR-017](../adr/ADR-017-versioned-prompts.md); processo em [`prompts.md`](../prompts.md).

## O que foi entregue

- **Estrutura e carregador** (`src/prompts/`): um arquivo por versão, um registro com a versão em uso e `loadPrompt`, que devolve texto, versão, id e hash. Os três prompts do sistema (agente da loja, agente do vendedor e roteador) saíram do código dos agentes e foram para o registro, com o mesmo texto de antes.
- **Trava:** `prompts.lock.json` e um teste que falha se o texto de uma versão publicada muda ou se uma versão é apagada.
- **Versão em toda execução e entrada de auditoria:** o id vai para o log de auditoria (já ia, mas agora vem do registro e não de um rótulo escrito à mão), para o passo de rastreio de cada chamada ao modelo e para o resultado do agente (`AgentResult.promptVersion`).
- **Rollback sem deploy** com `PROMPT_VERSION_<NOME>`.
- **Processo para evoluir um prompt:** [`prompts.md`](../prompts.md).

## Testes rodados localmente

API: 67 testes dos pacotes `prompts`, `agents` e `llm` passaram (9 novos: trava, estrutura do registro, ids distintos, carregamento, rollback, versão inexistente, preenchimento do roteador, os agentes usando o registro; mais um no laço do agente). Prettier.

## Limites

- O conjunto de avaliação (PBI-38) ainda não existe, então o passo "rodar as avaliações" do processo é manual por enquanto.
- A trava prova que o texto não mudou, não que é bom. O protocolo do laço do agente e as descrições das ferramentas ficam no código.
