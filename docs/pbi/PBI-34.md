# PBI-34: Memória de longo prazo

Pull request: `pbi/34-long-term-memory` → `pbi/38-evals` (branch empilhada: a política v7 herda a v6). Detalhes e limites em [`memoria-de-longo-prazo.md`](../memoria-de-longo-prazo.md).

## O que foi entregue

- **Fatos confirmados com a origem:** a tabela `MemoryFact` e a ferramenta `memory.remember`, que passa pelo cartão de aprovação (a pessoa vê a frase exata).
- **Comando de esquecer com auditoria que não guarda o conteúdo:** `memory.forget` (um fato ou tudo) e `DELETE /memory/facts`; a auditoria leva só o tamanho, o id e quantos saíram, e o texto também sai da aprovação que o propôs.
- **Conteúdo externo não vira instrução:** o filtro recusa o que parece ordem, tag, link, chave ou cartão antes de propor; os fatos entram no prompt como dado, sem `<` nem `>`; o prompt manda não guardar texto de produto, cliente ou documento.
- **Isolamento entre usuários provado em linhas de uma base montada em memória**, e casos novos nas avaliações (o visitante não usa a memória, uma ordem não vira fato, uma ferramenta não aceita `userId`).
- Política v7 e o prompt do vendedor na versão 5.

## Testes rodados localmente

API: 198 testes dos pacotes `memory`, `tools`, `policy`, `agents` e `evals` (novos: o filtro de fatos, o serviço com isolamento, as ferramentas, o controlador, o laço do agente com fatos e a política v7). `tsc` e `eslint` limpos. A migração não foi aplicada aqui; o CI a aplica.

## Limites

O filtro é uma lista de padrões; uma pessoa pode aprovar sem ler um cartão proposto a partir de texto envenenado; sem tela no painel; nunca rodou com o modelo de verdade.
