# PBI-36: Conectores corporativos

Pull request: `pbi/36-connectors` → `staging`. Detalhes e limites em [`conectores.md`](../conectores.md).

## O que foi entregue

- **A interface `DataSourceConnector`:** um conector só lê e descreve (colunas, linhas com o número da linha e problemas do arquivo).
- **O conector CSV** e a **importação de produtos** em cima dele: `POST /connectors/csv/products/preview` e `/import` (só `SELLER`), o BFF, a página `/panel/import` (escolher o arquivo, ver a conferência de cada linha, importar) e a auditoria que guarda só as contagens.
- Cada linha passa pelas regras do formulário de produto; a loja é sempre a da conta; uma categoria que falta é criada; um SKU repetido é relatado.

## Resultado, sem enfeite

Só **CSV**: uma planilha `.xlsx` não é lida (precisaria de uma biblioteca nova) e o pedido de "planilha" do backlog fica pela metade. O conector de ERP simulado, marcado `[cut]`, não foi feito.

## Testes rodados localmente

API: 29 testes do pacote `connectors` (o leitor de CSV, o separador, a recusa de arquivos ruins, os preços, o mapa de colunas, a conferência por linha, a importação isolada na loja do vendedor e a auditoria). `tsc` e `eslint` limpos; web: `next build`; BFF: `tsc`.

## Limites

Só CSV e só produtos; nunca usado com uma planilha real; uma importação que falha no meio deixa os produtos que já entraram.
