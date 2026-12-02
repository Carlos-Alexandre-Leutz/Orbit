# Conectores de dados

**Última atualização: 2026-12-01 (PBI-36).** Como o Orbit lê dados que a loja guarda fora dele. Hoje existe **um** conector, o de planilhas exportadas como **CSV**, usado para importar produtos. O de ERP simulado, marcado `[cut]` no backlog, não foi feito.

## A interface (`DataSourceConnector`)

Um conector só **lê e descreve**: devolve as colunas, as linhas (cada uma com o número da linha que a pessoa vê na planilha) e os problemas do arquivo em si. Ele nunca interpreta um valor nem decide o que é permitido; isso é do serviço que o usa, para que toda fonte nova passe pelas mesmas conferências.

## O conector CSV (`CsvConnector`)

- Lê o texto em formato RFC 4180: células entre aspas, aspas dobradas e quebras de linha dentro de aspas. Descobre o separador (vírgula, ponto e vírgula do Excel em português, ou tabulação) e ignora o marcador BOM.
- Os nomes das colunas ficam sem acento e em minúsculas (`Preço (R$)` vira `preco_r`).
- É **estrito no tamanho**: um arquivo de mais de 200 KB ou de mais de 500 linhas é recusado inteiro, em vez de lido pela metade.
- Uma linha com o número errado de células é **relatada com o número da linha** e as outras continuam.
- **Planilha `.xlsx` não é lida**: é um zip de XML, e ler exigiria uma biblioteca nova. O conector reconhece o arquivo e pede para exportar como CSV.

## Importar produtos (`/panel/import`)

O vendedor escolhe o arquivo, vê **a conferência de cada linha** e só então importa. A API é `POST /connectors/csv/products/preview` (não grava nada) e `/import`, só para o papel `SELLER`.

- As colunas são achadas pelos nomes de sempre, em inglês ou português: `sku` (ou `codigo`), `name` (`nome`), `description` (`descricao`), `price` (`preco`) ou `priceCents`, `stock` (`estoque`) e `category` (`categoria`).
- O **preço** aceita `45`, `45.5`, `45,50` e `R$ 1.234,56`; vira centavos inteiros.
- **Cada linha passa pelas mesmas regras do formulário de produto** (o DTO), e uma que falha é mostrada com a linha e o motivo, sem parar as outras. Um SKU que a loja já tem é relatado, não sobrescrito.
- Uma categoria que não existe **é criada**.
- **A loja é sempre a da conta do vendedor**: uma coluna chamada `store` ou `storeId` no arquivo é ignorada.
- O log de auditoria guarda **quantos** produtos entraram e quantos falharam, não o conteúdo do arquivo.

## Limites

- Só CSV, só produtos, só importação: não há exportação nem outras fontes (pedidos, clientes, estoque em lote).
- O arquivo é lido no navegador e mandado como texto: o teto de 200 KB vem do corpo da requisição.
- Uma importação grande (500 linhas) cria os produtos um a um, e uma falha no meio deixa os que já entraram.
- Nunca foi usado com uma planilha de verdade de um lojista; os testes usam arquivos escritos à mão.
