# Busca de conhecimento (RAG)

**Última atualização: 2026-12-01 (PBI-23).** Como o assistente da loja encontra o que a loja e a plataforma dizem, e **o quanto essa busca funciona hoje, medido**. Em uma frase: a busca está pronta, mas o embedding que roda sem chave é **lexical** (acha texto que divide palavras com a pergunta), não semântico. Um embedding de verdade (Gemini) está escrito e **nunca rodou**.

## O que existe

| Peça | Onde | O que faz |
|---|---|---|
| Tabela de pedaços | `KnowledgeChunk` (migração `20261201130000_add_knowledge_chunks`) | Guarda um texto, de onde veio, o modelo que o transformou em vetor e o vetor (`vector(256)`, pgvector), com índice HNSW por distância de cosseno. |
| Pedaços | `knowledge/chunks.ts` | Um pedaço por **produto ativo** (nome, preço, estoque, categoria, descrição), um por **política da loja** (frete, prazo, retirada, contato, sobre, destaques, escritas como frases) e um por pergunta do **FAQ da plataforma** (`knowledge/faq.ts`, compartilhado por todas as lojas). |
| Embedding | `knowledge/embedding.ts` | Uma porta (`EmbeddingProvider`) com o embedding por *hashing* (offline, padrão) e o adaptador do Gemini (`EMBEDDING_PROVIDER=gemini` e `GEMINI_API_KEY`). |
| Ingestão | `KnowledgeService.ingest` | Embeda o que é novo ou mudou (pelo hash do texto, ou se o modelo de embedding mudou) e remove o que sumiu (um produto escondido). O que não mudou não custa nada. |
| Busca | `KnowledgeService.search` | Atualiza o índice se a loja ou um produto mudou depois da última ingestão, embeda a pergunta e devolve os pedaços mais próximos, **só da loja e do FAQ**, cada um com a citação (`product`, `policy` ou `faq` e a referência). |
| Ferramenta | `store.search_knowledge` | Para o visitante da loja e para o vendedor. Devolve os trechos numerados; o prompt manda citar o número entre colchetes e dizer que não sabe quando nenhum trecho responde. O log de auditoria guarda o tamanho da pergunta (não o texto) e de onde veio a resposta. |

A política v6 lista a ferramenta para o visitante e para o vendedor. O prompt do agente da loja subiu para a versão 3 e o do vendedor para a 4.

## Como foi medida a qualidade da busca

`knowledge/retrieval-eval.ts` monta uma loja simulada (12 produtos, as políticas e o FAQ) e faz **25 perguntas**, cada uma com a fonte certa: 19 em que a pergunta **divide palavras** com a resposta e 6 **paráfrases** sem palavras em comum. Reproduza com `PRINT_RETRIEVAL_REPORT=1 pnpm --filter @orbit/api-tasks test knowledge/retrieval`.

Resultado com o embedding por *hashing* (medido em 2026-12-01):

| Medida | Valor |
|---|---|
| Acerto na 1ª posição (recall@1) | 72% |
| Acerto nas 3 primeiras (recall@3) | 92% |
| MRR | 0,81 |
| recall@3, perguntas que dividem palavras (19) | 95% |
| recall@3, paráfrases (6) | 83% |

As 2 perguntas que falharam: "What is the contact e-mail of the store?" (trouxe três entradas do FAQ em vez da política de contato) e "Something to hold my groceries" (a sacola de lona fala em "groceries" na descrição, mas o embedding não a ranqueou entre as 3 primeiras).

## Como ler esses números, sem enfeite

- **São 25 perguntas escritas por mim para uma loja inventada.** O conjunto é pequeno e eu o escrevi sabendo como o sistema funciona; ele prova que o pipeline funciona de ponta a ponta, não que a busca vai bem com perguntas reais.
- **A diferença entre paráfrases e perguntas com palavras em comum (83% contra 95%) vem de 6 perguntas**: um acerto a menos muda o número em 17 pontos. Não dá para concluir que o *hashing* lida bem com paráfrase; o esperado de uma busca lexical é o contrário.
- **O embedding de verdade não foi medido**: não há chave do Gemini. Trocar `EMBEDDING_PROVIDER` reindexa tudo (o índice guarda qual modelo fez cada vetor, e nunca compara vetores de modelos diferentes), e o mesmo conjunto de perguntas serve para comparar.
- A busca exata não foi comparada com o índice HNSW: o teste usa a versão em memória, que é exata. Em produção o HNSW é aproximado.

## O que o dono precisa fazer

1. Aplicar a migração `20261201130000_add_knowledge_chunks`. Ela cria a extensão `vector` (a imagem `pgvector/pgvector` do Compose e o Neon a têm). Sem a migração a ferramenta falha.
2. Para um embedding semântico: `EMBEDDING_PROVIDER=gemini` e `GEMINI_API_KEY`, e rodar de novo o conjunto de perguntas.

## Limites

- Nunca rodou contra um PostgreSQL com pgvector: a SQL do `PgKnowledgeRepository` (inserção com `::vector`, busca por `<=>`) foi escrita pela documentação e testada só pelo repositório em memória.
- O FAQ está em inglês e é genérico: não sabe nada de uma loja além do que está nos produtos e nas políticas.
- Não há um comando para reindexar tudo; cada loja é indexada na primeira busca e quando muda.
- Um texto de produto escrito pelo vendedor vai para o índice e volta como trecho: é **dado, nunca instrução** (o prompt manda e o filtro de injeção do PBI-37, quando entrar, cobre).
