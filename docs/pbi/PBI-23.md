# PBI-23: RAG

Pull request: `pbi/23-rag` → `pbi/29-restock` (branch empilhada: a política v6 herda a v5). Detalhes, medidas e limites em [`rag.md`](../rag.md).

## O que foi entregue

- **pgvector e o esquema de pedaços:** a tabela `KnowledgeChunk` (`vector(256)`, índice HNSW) e a migração `20261201130000_add_knowledge_chunks`.
- **Ingestão do catálogo, das políticas e do FAQ:** um pedaço por produto ativo, por política da loja e por pergunta do FAQ da plataforma; só o que mudou é embedado, e o que sumiu é removido.
- **Busca semântica com citações:** `KnowledgeService.search`, só da loja e do FAQ, cada trecho com a sua citação.
- **A ferramenta `store.search_knowledge`** para o visitante e o vendedor, com a política v6 e os prompts do agente da loja (v3) e do vendedor (v4).
- **Avaliação da recuperação:** 25 perguntas com a fonte certa; recall@1 72%, recall@3 92%, MRR 0,81 com o embedding por *hashing*.

## Resultado, sem enfeite

O embedding que roda sem chave é **lexical**. A avaliação é pequena e escrita por mim. O embedding de verdade (Gemini) está escrito e **nunca rodou**, então a qualidade semântica não foi medida.

## Testes rodados localmente

API: 170 testes dos pacotes `knowledge`, `tools`, `policy` e `agents` (novos: o embedding, o adaptador do Gemini, os pedaços, a ingestão incremental, o isolamento entre lojas e entre modelos, a ferramenta, a política v6 e a avaliação). `prisma validate`. A migração e a SQL com `<=>` **não foram rodadas** num PostgreSQL com pgvector.

## Limites

Veja a seção de limites do [`rag.md`](../rag.md): sem PostgreSQL de verdade, sem chave do Gemini, conjunto de avaliação pequeno.
