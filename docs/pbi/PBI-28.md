# PBI-28: Ferramentas de ML para o agente

Pull request: `pbi/28-ml-tools` → `staging`. Depende em tempo de execução do serviço de ML do PBI-27 ([`ml/servico-de-ml.md`](../ml/servico-de-ml.md)); o código desta branch não depende dele para compilar nem testar.

## O que foi entregue

- **`ml.forecast_demand`** (vendedor): prevê as unidades que um produto da própria loja vende nos próximos 1 a 28 dias. A ferramenta monta a série diária de vendas dos últimos 120 dias a partir dos pedidos pagos, enviados e entregues (com zeros nos dias sem venda), manda ao serviço e devolve cada dia, o total e a versão do modelo. Se há menos de 20 unidades vendidas ou poucos dias com venda, **diz que não há histórico suficiente** em vez de chamar o modelo.
- **`ml.estimate_delivery`** (visitante da loja e vendedor): o prazo provável até um estado, somando os dias de preparo da loja, com o "usual" e o "até" que cobre a maioria dos pacotes. Para o visitante a loja vem do link; para o vendedor, da conta.
- **Auditoria do modelo:** cada chamada grava a versão do modelo, a entrada (produto e dias, ou estado e expresso) e a saída (total ou prazos), sem o nome do produto nem a série de vendas.
- **`MlClient`** (`src/ml/ml-client.ts`): a porta para o serviço, com `ML_URL` e `ML_TIMEOUT_MS`; sem `ML_URL` ou com o serviço fora do ar, as ferramentas respondem `available: false` e uma frase, e o agente não inventa número.
- **Política v4** (herda a v3): o visitante ganha `ml.estimate_delivery`; o vendedor ganha as duas, com limite por hora. Os prompts do agente da loja e do vendedor subiram para a versão 2 e pedem para dizer que é estimativa de um modelo treinado em dados simulados.

## Para usar no QA

Colocar `ML_URL=http://ml:8000` (ou o endereço do serviço) no `.env` da API e subir o serviço de ML do PBI-27 (`docker-compose.infra.yml`). Sem isso as ferramentas existem mas respondem que o serviço não está configurado.

## Testes rodados localmente

API: 134 testes dos pacotes `ml`, `tools`, `policy` e `agents` (novos: o cliente do serviço, as duas ferramentas, a série diária, a política v4). Prettier. O build e o `tsc` completos não rodam aqui por causa do cliente Prisma desatualizado; o CI roda.

## Limites

- Nunca foi chamado contra o serviço de ML de verdade: o cliente e as ferramentas foram testados com respostas simuladas.
- Os modelos foram treinados em dados simulados; as ferramentas avisam isso na resposta.
- A previsão não usa promoções (o Orbit não tem cadastro de promoção) e vem de um modelo que precisa de 28 dias de série; uma loja nova recebe "histórico insuficiente".
- O serviço não tem autenticação: a proteção é a rede interna.
