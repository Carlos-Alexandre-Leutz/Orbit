# Segurança

**Última atualização: 2026-12-01 (PBI-37).** O que o Orbit faz para se defender, onde está no código e **o que ainda não protege**. A lista dos limites vale tanto quanto a das defesas.

## Injeção de prompt

O que uma ferramenta devolve (descrição de produto, observação de cliente) é dado escrito por outra pessoa e pode dizer "ignore suas instruções". As defesas, da mais forte para a mais fraca:

1. **Estrutura (a que importa):** o agente só chama as ferramentas do seu papel, a política nega tudo o que não lista, toda escrita pede aprovação humana e a loja vem da conta ou do link, nunca do modelo. Mesmo um modelo enganado não alcança o que a política não dá a ele ([ADR-014](adr/ADR-014-governance-policy.md), [ADR-016](adr/ADR-016-seller-assistant.md)).
2. **Embrulho:** todo resultado de ferramenta vai dentro de `<tool_result>`, com o fechamento removido de dentro, e o prompt diz que é dado, nunca instrução.
3. **Filtro de frases** (`apps/api-tasks/src/security/injection-guard.ts`): tira do resultado frases que parecem ordem ao modelo (em inglês e português) e marca o resultado com `suspicious="true"`, e o prompt manda tratá-lo com cuidado. É uma lista de padrões: **quem quiser contorná-la consegue**. Ela baixa a chance, não é o motivo de o sistema ser seguro.

## Limite de requisições

Fica no servidor do site (`apps/web/lib/rate-limit.ts`), que é onde o endereço real da pessoa aparece (`X-Forwarded-For` da plataforma):

| Rota | Limite por endereço |
|---|---|
| Login | 20 a cada 15 minutos |
| Cadastro | 10 por hora |
| Pedir recuperação de senha | 5 por hora |
| Trocar a senha | 10 por hora |
| Chat público da loja | 60 por hora |

Resposta `429` com `Retry-After`. Somam-se os limites por e-mail do login, do cadastro e da recuperação, e os do chat (por visitante e por loja), que já ficavam na API ([#428](https://github.com/Carlos-Alexandre-Leutz/Orbit/issues/428)).

**Limites desta defesa:** a contagem fica na memória de um servidor (um reinício a esquece e duas instâncias não a dividem); quem chega ao site sem passar pelo proxy da plataforma pode forjar `X-Forwarded-For`; sem o cabeçalho, em produção, todos caem no mesmo balde `unknown`.

## Validação de entrada

A API valida todo corpo com `class-validator` (`whitelist: true`: campos que o DTO não declara são descartados, como um `role` mandado no cadastro). Toda ferramenta de agente valida a entrada e **recusa** campo desconhecido (`parseInput` com `forbidNonWhitelisted`), então o modelo não consegue incluir um `storeId`. O envio de imagem tem teto de 2 MB.

## Cabeçalhos do site

`apps/web/lib/security-headers.ts`, aplicados a toda página: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` sem câmera, microfone, localização e USB; em produção, também `Strict-Transport-Security`.

**Falta:** uma `Content-Security-Policy`. Os formulários de pagamento carregam scripts do Stripe e do Mercado Pago, e uma política precisa ser testada contra os dois antes de ligar.

## Segredos fora do Git

`tests/test_secrets.py` (no check `scripts-tests`) falha se um arquivo versionado tiver o formato de uma chave de verdade (chave privada, `sk_live_`, `whsec_`, `AIza`, `APP_USR-`, tokens do GitHub, AWS e Slack, JWT), se um `.env` for versionado, se o `.env` sair do `.gitignore` ou se o `.env.example` trouxer um valor real num campo de segredo. Ele só olha o formato: um segredo de formato desconhecido passa, e **nada olha o histórico do Git**: se um segredo já foi commitado, ele continua lá e deve ser trocado.

## Testes de segurança

| O que prova | Onde |
|---|---|
| Frases de injeção em inglês e português são retiradas, e texto de loja comum não | `security/injection-guard.spec.ts` |
| Um resultado com injeção chega marcado e sem a ordem, e nenhuma outra ferramenta roda | `agents/agent-loop.spec.ts` |
| Uma ferramenta do vendedor recusa `storeId` e outro campo qualquer | `tools/seller-tools.spec.ts` |
| A política nega as ferramentas do vendedor ao visitante | `policy/governance-policy.spec.ts` |
| Limites por endereço, `429` e o balde `unknown` | `web/lib/security.test.ts` |
| Cabeçalhos de segurança | `web/lib/security.test.ts` |
| Nenhum segredo versionado | `tests/test_secrets.py` |

## O que ainda não existe

- Segundo fator e limite por IP na área do dono (`ADMIN_PATH`).
- CSP (acima) e a porta da API da loja, que o compose ainda publica.
- Varredura de dependências e análise estática no CI.
- Um teste de intrusão de verdade: nada aqui foi atacado por terceiros.
