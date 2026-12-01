# PBI-27: Serviço de ML em FastAPI

Pull request: `pbi/27-ml-service` → `pbi/26-delivery-time` (branch empilhada). Detalhes em [`ml/servico-de-ml.md`](../ml/servico-de-ml.md).

## O que foi entregue

- **Endpoints de previsão:** `POST /forecast` (demanda diária, com promoção planejada) e `POST /delivery/estimate` (trânsito usual, "até" e total com o preparo da loja), mais `GET /health` e `GET /models`.
- **Modelos persistidos com `joblib` e metadados** (versão, data, métricas contra a linha de base, hash dos dados e versões das bibliotecas), numa pasta de modelos; a subida carrega o mais recente e treina o que faltar.
- **Cartões dos modelos** em `docs/ml/` (previsão de demanda e prazo de entrega, nos PBIs 25 e 26) e o documento do serviço.
- **Rede interna:** o `ml` só tem `expose`, sem porta publicada; ganhou um volume `ml_models` e `start_period` no healthcheck.
- A pasta `services/ml/models/` entrou no `.gitignore`.

## Testes rodados localmente

`pytest` em `services/ml`: 43 testes (10 novos: saúde, modelos, previsão, entrada inválida, promoção, estimativa de entrega, salvar e carregar, versão mais recente, 503 sem modelos). `ruff check` e `ruff format`.

## Limites

- A imagem do Docker não foi construída aqui, nem o volume foi usado; o CI constrói a imagem.
- O serviço não tem autenticação; a defesa é a rede interna.
- Dados simulados.
