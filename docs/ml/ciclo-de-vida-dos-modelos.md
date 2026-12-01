# Ciclo de vida dos modelos

**Última atualização: 2026-12-01 (PBI-31).** Como um modelo é aceito, promovido, retreinado e vigiado. **Os dados são simulados** ([`dados-simulados.md`](dados-simulados.md)): o retreino semanal treina em dados simulados de novo, não em vendas reais.

## 1. O portão (gate)

`python -m app.gate` treina um candidato de cada modelo e o julga. Um candidato é **bloqueado** quando:

- **não ganha da própria linha de base** (o erro não é menor, ou o ROC-AUC não passa de 0,5); ou
- **perde habilidade (skill) para a referência** em mais que a tolerância (0,05).

A *skill* é quanto o modelo ganha sobre a linha de base: `1 - erro / erro da linha de base` nos modelos de erro, e o quanto o ROC-AUC passa de 0,5 sobre o 0,5 possível no de risco. Ela existe porque o erro bruto não se compara de uma semana de dados para outra (os volumes mudam), mas o ganho sobre a linha de base sim.

A **referência** é `services/ml/metrics/reference.json`, versionada. Mudar o que é "bom o bastante" é mudar esse arquivo num pull request (`python -m app.gate --update-reference`), então uma pessoa lê cada mudança. O portão roda **no CI** (check `python`): uma mudança de código que piora um modelo reprova.

## 2. A aprovação

Treinar não é servir. O serviço usa a **versão promovida** de cada modelo (`production.json`) e, se nenhuma foi promovida, a mais nova. Promover é `python -m app.promote MODELO VERSÃO --approved-by NOME`: sem o nome de quem aprovou, ele recusa. Nada se promove sozinho.

## 3. O retreino semanal

O workflow `ml-retrain` (segunda-feira às 6h UTC, ou sob demanda) roda `python -m app.retrain`: treina um candidato em dados simulados novos (uma semente por semana), passa pelo portão, calcula o desvio dos dados e publica o relatório no resumo do job e como artefato. **Nunca promove.** Uma pessoa lê o relatório e decide.

## 4. Monitoramento de desvio (drift)

Para cada feature vinda dos dados, o PSI (índice de estabilidade populacional) compara os dados de antes com os últimos 90 dias: abaixo de 0,1 é estável, de 0,1 a 0,25 é um desvio moderado e acima de 0,25 é significativo. As features de calendário (tendência, sazonalidade, correria, dia da semana) ficam de fora, porque diferem entre duas janelas por construção.

Desvio é um aviso, não uma prova: uma feature pode se mexer e o modelo continuar bom, ou piorar sem nenhuma se mexer.

## Limites

- O retreino semanal é uma **simulação**: com dados simulados ele só mostra que o mecanismo funciona. Com vendas reais, a etapa de dados teria de ler o banco.
- O portão compara a skill com uma referência gravada: se a referência for baixa, o portão é frouxo. A tolerância (0,05) é uma escolha minha.
- Nenhum ciclo foi rodado no GitHub Actions ainda: o workflow semanal só roda a partir da branch `main`, e o passo do portão no CI roda neste pull request pela primeira vez.
- A promoção é um comando manual; não há aprovação dentro do GitHub.
