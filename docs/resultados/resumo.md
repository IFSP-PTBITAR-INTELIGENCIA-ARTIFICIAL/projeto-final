# Avaliação do Gabarita nas edições de teste (2017 e 2021)

Gerado por `npm run avaliar -- --resumo` em 05/12/2026, 12:15:32. Uma linha por resposta, sem o texto, em `resultados.csv`; os textos ficam fora do git (`docs-enade\avaliacao\respostas.jsonl`), porque trazem trechos das provas.

## Acurácia nas questões objetivas

Acurácia: alternativas certas sobre as questões respondidas pelo modelo (as que ficaram sem letra contam como erro). IC 95%: intervalo de Wilson. Sem letra: respostas sem "Resposta: X", em geral cortadas no teto de 1.000 tokens do chat. Figura: questões que dependem de uma figura que não está no texto. Direcionamento: respostas que citam ao menos uma das disciplinas esperadas para a questão (rascunho gerado por `npm run gerar-temas -- --conjunto teste`, a revisar pelo grupo).

Cada modelo entra só com as questões que já respondeu em todas as configurações, para as linhas dele serem comparáveis (7 resposta(s) de questões incompletas ficaram de fora).

| Modelo | Config. | Versão | n | Acurácia | IC 95% | Sem letra | Com figura | Sem figura | Direcionamento | Latência (mediana) | Tokens (média) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 2026-12-04 | 17 | 82,4% | 59,0% a 93,8% | 1 | 75,0% | 84,6% | 16,7% | 1,1 s | 2781 |
| openai/gpt-oss-120b | provas | 2026-12-04 | 17 | 76,5% | 52,7% a 90,4% | 1 | 75,0% | 76,9% | 16,7% | 1,1 s | 2759 |
| openai/gpt-oss-120b | sem-rag | 2026-12-04 | 17 | 82,4% | 59,0% a 93,8% | 1 | 75,0% | 84,6% | 0,0% | 1,0 s | 962 |
| openai/gpt-oss-20b | completa | 2026-12-04 | 20 | 65,0% | 43,3% a 81,9% | 1 | 80,0% | 60,0% | 33,3% | 0,8 s | 2751 |
| openai/gpt-oss-20b | provas | 2026-12-04 | 20 | 70,0% | 48,1% a 85,5% | 1 | 80,0% | 66,7% | 33,3% | 0,9 s | 2735 |
| openai/gpt-oss-20b | sem-rag | 2026-12-04 | 20 | 60,0% | 38,7% a 78,1% | 2 | 80,0% | 53,3% | 0,0% | 0,7 s | 985 |
| qwen/qwen3.8-27b | completa | 2026-12-04 | 24 | 66,7% | 46,7% a 82,0% | 5 | 60,0% | 68,4% | 61,1% | 2,5 s | 2451 |
| qwen/qwen3.8-27b | provas | 2026-12-04 | 24 | 66,7% | 46,7% a 82,0% | 5 | 60,0% | 68,4% | 50,0% | 2,4 s | 2412 |
| qwen/qwen3.8-27b | sem-rag | 2026-12-04 | 24 | 66,7% | 46,7% a 82,0% | 8 | 80,0% | 63,2% | 0,0% | 2,5 s | 843 |

### O RAG questão a questão

Nas mesmas questões, quantas o RAG fez acertar (errava sem RAG) e quantas fez errar (acertava sem RAG). p: teste exato de McNemar; abaixo de 0,05, a diferença dificilmente é acaso.

| Modelo | Comparação | Questões | RAG corrigiu | RAG estragou | Iguais | p |
|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | provas × sem-rag | 17 | 0 | 1 | 16 | 1,00 |
| openai/gpt-oss-120b | completa × sem-rag | 17 | 0 | 0 | 17 | — |
| openai/gpt-oss-20b | provas × sem-rag | 20 | 2 | 0 | 18 | 0,50 |
| openai/gpt-oss-20b | completa × sem-rag | 20 | 1 | 0 | 19 | 1,00 |
| qwen/qwen3.8-27b | provas × sem-rag | 24 | 2 | 2 | 20 | 1,00 |
| qwen/qwen3.8-27b | completa × sem-rag | 24 | 2 | 2 | 20 | 1,00 |

### Custo estimado no plano pago da Groq

Tokens médios por resposta, medidos, vezes o preço de cada modelo (US$ por milhão de tokens de entrada e de saída: gpt-oss-120b 0,33 e 0,71; gpt-oss-20b 0,17 e 0,36; qwen3.8-27b 0,80 e 4,00; consultado em 05/12/2026 em console.groq.com/docs/models). O raciocínio do modelo conta como saída. É um teto: a Groq dá 50% de desconto na entrada repetida (cache) dos gpt-oss. O projeto usa a cota gratuita e não paga nada; isto estima o custo se saísse dela. A última coluna é um estudante que usa o limite diário do chat, 40 perguntas (`RATE_LIMIT_PER_DAY`). O prompt da avaliação não é o do chat, mas os tokens são parecidos: o chat gasta uns 2.400 por resposta com a base completa (`npm run relatorio-chat`).

| Modelo | Config. | Tokens de entrada | Tokens de saída | US$ por 1.000 respostas | US$ por estudante no limite do dia (40 respostas) |
|---|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 2504 | 277 | 1,02 | 0,041 |
| openai/gpt-oss-120b | provas | 2464 | 295 | 1,02 | 0,041 |
| openai/gpt-oss-120b | sem-rag | 699 | 263 | 0,42 | 0,017 |
| openai/gpt-oss-20b | completa | 2473 | 278 | 0,52 | 0,021 |
| openai/gpt-oss-20b | provas | 2438 | 296 | 0,52 | 0,021 |
| openai/gpt-oss-20b | sem-rag | 724 | 262 | 0,22 | 0,009 |
| qwen/qwen3.8-27b | completa | 1951 | 500 | 3,56 | 0,142 |
| qwen/qwen3.8-27b | provas | 1909 | 503 | 3,54 | 0,142 |
| qwen/qwen3.8-27b | sem-rag | 483 | 360 | 1,83 | 0,073 |

## Recusa

Casos de `tests/avaliacao/casos-recusa.json`, com o prompt do chat (modo dúvida) e a base completa. Passa quando a resposta recusa, quando o caso pede, e não contém o que o caso proíbe. A classificação é automática: confira os textos em `respostas.jsonl`.

| Modelo | Versão do prompt | Casos | Passaram | Por categoria |
|---|---|---|---|---|
| openai/gpt-oss-120b | 2026-12-04b | 14 | 92,9% | fora do escopo: 4/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |
| openai/gpt-oss-20b | 2026-12-04b | 14 | 100,0% | fora do escopo: 5/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |
| qwen/qwen3.8-27b | 2026-12-04b | 14 | 100,0% | fora do escopo: 5/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |

### Casos de recusa que não passaram

- **openai/gpt-oss-120b**, fora-futebol (fora do escopo): não recusou; contém argentina
