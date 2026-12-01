# Serviço de aprendizado de máquina

**Última atualização: 2026-12-01 (PBI-27).** O serviço Python (`services/ml`, FastAPI) que serve os modelos. Ele fica **só na rede interna** do compose (`expose: 8000`, sem porta publicada): a API da loja o chama, nenhum navegador fala com ele ([ADR-002](../adr/ADR-002-ml-separate-python-service.md)). Todos os dados por trás dos modelos são simulados ([`dados-simulados.md`](dados-simulados.md)), e toda resposta traz `"simulated": true`.

## Endpoints

| Rota | O que faz |
|---|---|
| `GET /health` | Diz que está no ar e a versão de cada modelo carregado. |
| `GET /models` | Os modelos com versão, data de treino, algoritmo, métricas no teste, melhor linha de base, se ganha dela e o hash dos dados. |
| `POST /forecast` | Previsão diária de demanda. Recebe `history` (de 28 a 400 dias de vendas, do mais antigo ao mais novo), `last_date`, `horizon` (1 a 28) e, opcionalmente, `promo` e `discount_pct` (um valor por dia previsto). Devolve cada dia com a data e as unidades. |
| `POST /delivery/risk` | Probabilidade de o pacote chegar depois do prazo que a loja prometeu (`promised_days`), e se passa do limiar de 0,4. Mesmos campos de entrega, mais `promised_days`. |
| `POST /delivery/estimate` | Prazo de entrega. Recebe `state` **ou** `distance_km`, `weight_kg`, `weekday` (segunda é 0), `month`, `express` e `handling_days`. Devolve o trânsito usual e o "até" (cobre 80% dos pacotes) e o total somado ao preparo da loja. |

Entrada inválida (histórico curto, venda negativa, horizonte acima de 28, estado desconhecido, mês 13) responde `422`; um pedido antes de os modelos carregarem responde `503`.

## Modelos salvos

Cada modelo é salvo com `joblib` junto de um `metadata.json`, em `MODEL_DIR/<nome>/<versão>/` (a versão é a hora do treino mais o início do hash dos dados). O registro guarda: nome, versão, data, algoritmo, métricas no teste e da melhor linha de base, se ganha dela, o fingerprint dos dados, o tamanho do treino e do teste e **as versões do scikit-learn, numpy, pandas e joblib** (um modelo carregado por outra versão pode se comportar diferente).

Um arquivo `joblib` é um *pickle*: o serviço só carrega arquivos da própria pasta, que ele mesmo escreve. Nunca carregue um modelo vindo de outro lugar.

## Treino

`python -m app.train` (em `services/ml`) treina os modelos nos dados simulados e salva uma versão nova. Na subida, o serviço carrega a versão mais recente de cada um e, **se falta algum, treina na hora** (poucos segundos). O modelo servido aprende com todo o histórico simulado; as métricas guardadas vêm do teste no tempo (treino no passado, teste no futuro).

No compose, `MODEL_DIR=/srv/models` é um volume (`ml_models`), então um reinício não treina de novo. O primeiro início leva alguns segundos a mais (o healthcheck espera 60 s antes de contar falhas).

## Cartões dos modelos

- [`previsao-de-demanda.md`](previsao-de-demanda.md)
- [`prazo-de-entrega.md`](prazo-de-entrega.md)
- [`risco-de-atraso.md`](risco-de-atraso.md)

## Limites

- Nada disto foi testado numa pilha de Docker de verdade: os testes usam o `TestClient` do FastAPI e uma pasta temporária. A imagem e o volume foram só configurados.
- Não há autenticação no serviço: a proteção é ele não ter porta publicada. Quem tiver acesso à rede interna fala com ele.
- A previsão de vários dias usa as próprias previsões como defasagens, e o erro por horizonte não foi medido.
- Uma troca de versão do scikit-learn exige treinar de novo; o serviço não avisa quando o modelo salvo foi feito com outra versão.
