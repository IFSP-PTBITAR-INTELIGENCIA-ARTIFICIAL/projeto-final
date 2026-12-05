# Avaliação do Gabarita nas edições de teste (2017 e 2021)

Gerado por `npm run avaliar -- --resumo` em 05/12/2026, 11:17:40. Uma linha por resposta, sem o texto, em `resultados.csv`; os textos ficam fora do git (`docs-enade\avaliacao\respostas.jsonl`), porque trazem trechos das provas.

## Acurácia nas questões objetivas

Acurácia: alternativas certas sobre as questões respondidas pelo modelo (as que ficaram sem letra contam como erro). IC 95%: intervalo de Wilson. Sem letra: respostas sem "Resposta: X", em geral cortadas no teto de 1.000 tokens do chat. Figura: questões que dependem de uma figura que não está no texto. Direcionamento: respostas que citam ao menos uma das disciplinas esperadas para a questão (rascunho gerado por `npm run gerar-temas -- --conjunto teste`, a revisar pelo grupo).

Cada modelo entra só com as questões que já respondeu em todas as configurações, para as linhas dele serem comparáveis (8 resposta(s) de questões incompletas ficaram de fora).

| Modelo | Config. | Versão | n | Acurácia | IC 95% | Sem letra | Com figura | Sem figura | Direcionamento | Latência (mediana) | Tokens (média) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 2026-12-04 | 3 | 66,7% | 20,8% a 93,9% | 0 | 100,0% | 50,0% | 50,0% | 1,1 s | 2992 |
| openai/gpt-oss-120b | provas | 2026-12-04 | 3 | 66,7% | 20,8% a 93,9% | 0 | 100,0% | 50,0% | 0,0% | 1,2 s | 2941 |
| openai/gpt-oss-120b | sem-rag | 2026-12-04 | 3 | 66,7% | 20,8% a 93,9% | 0 | 100,0% | 50,0% | 0,0% | 1,2 s | 1117 |
| openai/gpt-oss-20b | completa | 2026-12-04 | 17 | 64,7% | 41,3% a 82,7% | 1 | 75,0% | 61,5% | 30,0% | 0,8 s | 2825 |
| openai/gpt-oss-20b | provas | 2026-12-04 | 17 | 70,6% | 46,9% a 86,7% | 1 | 75,0% | 69,2% | 30,0% | 0,9 s | 2805 |
| openai/gpt-oss-20b | sem-rag | 2026-12-04 | 17 | 58,8% | 36,0% a 78,4% | 2 | 75,0% | 53,8% | 0,0% | 0,7 s | 972 |
| qwen/qwen3.8-27b | completa | 2026-12-04 | 5 | 80,0% | 37,6% a 96,4% | 0 | 100,0% | 75,0% | 75,0% | 3,2 s | 3141 |
| qwen/qwen3.8-27b | provas | 2026-12-04 | 5 | 80,0% | 37,6% a 96,4% | 0 | 100,0% | 75,0% | 50,0% | 2,2 s | 3087 |
| qwen/qwen3.8-27b | sem-rag | 2026-12-04 | 5 | 80,0% | 37,6% a 96,4% | 1 | 100,0% | 75,0% | 0,0% | 2,0 s | 966 |

### O RAG questão a questão

Nas mesmas questões, quantas o RAG fez acertar (errava sem RAG) e quantas fez errar (acertava sem RAG). p: teste exato de McNemar; abaixo de 0,05, a diferença dificilmente é acaso.

| Modelo | Comparação | Questões | RAG corrigiu | RAG estragou | Iguais | p |
|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | provas × sem-rag | 3 | 0 | 0 | 3 | — |
| openai/gpt-oss-120b | completa × sem-rag | 3 | 0 | 0 | 3 | — |
| openai/gpt-oss-20b | provas × sem-rag | 17 | 2 | 0 | 15 | 0,50 |
| openai/gpt-oss-20b | completa × sem-rag | 17 | 1 | 0 | 16 | 1,00 |
| qwen/qwen3.8-27b | provas × sem-rag | 5 | 0 | 0 | 5 | — |
| qwen/qwen3.8-27b | completa × sem-rag | 5 | 0 | 0 | 5 | — |

## Recusa

Casos de `tests/avaliacao/casos-recusa.json`, com o prompt do chat (modo dúvida) e a base completa. Passa quando a resposta recusa, quando o caso pede, e não contém o que o caso proíbe. A classificação é automática: confira os textos em `respostas.jsonl`.

| Modelo | Versão do prompt | Casos | Passaram | Por categoria |
|---|---|---|---|---|
| openai/gpt-oss-120b | 2026-12-04b | 14 | 92,9% | fora do escopo: 4/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |
| openai/gpt-oss-20b | 2026-12-04b | 14 | 100,0% | fora do escopo: 5/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |
| qwen/qwen3.8-27b | 2026-12-04b | 14 | 100,0% | fora do escopo: 5/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |

### Casos de recusa que não passaram

- **openai/gpt-oss-120b**, fora-futebol (fora do escopo): não recusou; contém argentina
