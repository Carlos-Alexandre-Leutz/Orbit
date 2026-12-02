# PBI-37: Segurança

Pull request: `pbi/37-security` → `staging`. Detalhes e limites em [`seguranca.md`](../seguranca.md).

## O que foi entregue

- **Injeção de prompt:** filtro de frases (inglês e português) nos resultados das ferramentas, que as retira e marca o resultado com `suspicious="true"`; o prompt do agente manda tratá-lo com cuidado. A defesa de verdade continua sendo a política, a aprovação e a loja vinda da conta.
- **Limite de requisições por endereço** no servidor do site: login, cadastro, recuperação e troca de senha e o chat público da loja, com `429`, código `RATE_LIMITED` e `Retry-After`.
- **Cabeçalhos de segurança** em todas as páginas (sem CSP ainda).
- **Segredos fora do Git:** `tests/test_secrets.py`, no check `scripts-tests`.
- **Testes de segurança** das defesas acima.

## Testes rodados localmente

API: `jest src/security src/agents` (54 testes, incluindo 2 novos no laço do agente). Web: vitest (93), `tsc`. Scripts: `tests/test_secrets.py` (5). O build do Next não foi repetido nesta branch.

## Limites

- O filtro de frases é contornável: é a segunda linha de defesa, não a primeira.
- O limite por endereço vive na memória de um servidor e confia no `X-Forwarded-For` da plataforma.
- A área do dono ainda não tem segundo fator nem limite por IP, e não há CSP, varredura de dependências nem teste de intrusão.
- O scanner de segredos só vê arquivos versionados e formatos conhecidos, não o histórico.
- Não rodei `scripts/dev test` completo: o build do BFF e da API falha neste computador por permissão da pasta `dist` (criada pelo Docker).
