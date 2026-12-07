# Avaliação do Gabarita nas edições de teste (2017 e 2021)

Gerado por `npm run avaliar -- --resumo` em 07/12/2026, 17:20:25. Uma linha por resposta, sem o texto, em `resultados.csv`; os textos ficam fora do git (`docs-enade\avaliacao\respostas.jsonl`), porque trazem trechos das provas.

## Acurácia nas questões objetivas

Acurácia: alternativas certas sobre as questões respondidas pelo modelo (as que ficaram sem letra contam como erro). IC 95%: intervalo de Wilson. Sem letra: respostas sem "Resposta: X", em geral cortadas no teto de 1.000 tokens do chat. Figura: questões que dependem de uma figura que não está no texto. Direcionamento: respostas que citam ao menos uma das disciplinas esperadas para a questão (rascunho gerado por `npm run gerar-temas -- --conjunto teste`, a revisar pelo grupo).

Cada modelo entra só com as questões que já respondeu em todas as configurações, para as linhas dele serem comparáveis (4 resposta(s) de questões incompletas ficaram de fora).

| Modelo | Config. | Versão | n | Acurácia | IC 95% | Sem letra | Com figura | Sem figura | Direcionamento | Latência (mediana) | Tokens (média) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 2026-12-04 | 57 | 78,9% | 66,7% a 87,5% | 3 | 80,0% | 78,6% | 15,6% | 1,3 s | 2911 |
| openai/gpt-oss-120b | provas | 2026-12-04 | 57 | 78,9% | 66,7% a 87,5% | 1 | 73,3% | 81,0% | 15,6% | 1,4 s | 2934 |
| openai/gpt-oss-120b | sem-rag | 2026-12-04 | 57 | 80,7% | 68,7% a 88,9% | 1 | 66,7% | 85,7% | 0,0% | 1,2 s | 1135 |
| openai/gpt-oss-20b | completa | 2026-12-04 | 67 | 67,2% | 55,3% a 77,2% | 4 | 72,2% | 65,3% | 31,4% | 0,8 s | 2902 |
| openai/gpt-oss-20b | provas | 2026-12-04 | 67 | 77,6% | 66,3% a 85,9% | 2 | 88,9% | 73,5% | 35,3% | 0,9 s | 2895 |
| openai/gpt-oss-20b | sem-rag | 2026-12-04 | 67 | 70,1% | 58,3% a 79,8% | 8 | 72,2% | 69,4% | 0,0% | 0,7 s | 1053 |
| qwen/qwen3.8-27b | completa | 2026-12-04 | 61 | 57,4% | 44,9% a 69,0% | 22 | 31,3% | 66,7% | 46,9% | 2,6 s | 2076 |
| qwen/qwen3.8-27b | provas | 2026-12-04 | 61 | 57,4% | 44,9% a 69,0% | 22 | 31,3% | 66,7% | 42,9% | 2,5 s | 2032 |
| qwen/qwen3.8-27b | sem-rag | 2026-12-04 | 61 | 60,7% | 48,1% a 71,9% | 23 | 50,0% | 64,4% | 0,0% | 2,5 s | 815 |

### Sem as questões com defeito de extração

Questões que chegam ao modelo com o texto errado: 2017-Q33 (as linhas 02 a 11 do código da questão foram coladas na alternativa E); 2021-Q35 (o questionário de percepção da prova veio colado no fim, e os símbolos lógicos, trocados). Elas continuam na acurácia principal, porque o conjunto de teste foi fixado antes da avaliação; esta tabela mostra quanto pesam.

| Modelo | Config. | n | Acurácia | IC 95% |
|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 55 | 80,0% | 67,6% a 88,4% |
| openai/gpt-oss-120b | provas | 55 | 80,0% | 67,6% a 88,4% |
| openai/gpt-oss-120b | sem-rag | 55 | 80,0% | 67,6% a 88,4% |
| openai/gpt-oss-20b | completa | 65 | 67,7% | 55,6% a 77,8% |
| openai/gpt-oss-20b | provas | 65 | 78,5% | 67,0% a 86,7% |
| openai/gpt-oss-20b | sem-rag | 65 | 72,3% | 60,4% a 81,7% |
| qwen/qwen3.8-27b | completa | 59 | 59,3% | 46,6% a 70,9% |
| qwen/qwen3.8-27b | provas | 59 | 59,3% | 46,6% a 70,9% |
| qwen/qwen3.8-27b | sem-rag | 59 | 62,7% | 50,0% a 73,9% |

### Acurácia nas respostas que chegaram à letra

Sem as respostas cortadas antes do "Resposta: X" (em geral no teto de 1.000 tokens). Mostra o quanto o modelo acerta quando termina; a diferença para a acurácia acima é o custo do teto.

| Modelo | Config. | Com letra | Acurácia nelas | IC 95% |
|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 54 de 57 | 83,3% | 71,3% a 91,0% |
| openai/gpt-oss-120b | provas | 56 de 57 | 80,4% | 68,2% a 88,7% |
| openai/gpt-oss-120b | sem-rag | 56 de 57 | 82,1% | 70,2% a 90,0% |
| openai/gpt-oss-20b | completa | 63 de 67 | 71,4% | 59,3% a 81,1% |
| openai/gpt-oss-20b | provas | 65 de 67 | 80,0% | 68,7% a 87,9% |
| openai/gpt-oss-20b | sem-rag | 59 de 67 | 79,7% | 67,7% a 88,0% |
| qwen/qwen3.8-27b | completa | 39 de 61 | 89,7% | 76,4% a 95,9% |
| qwen/qwen3.8-27b | provas | 39 de 61 | 89,7% | 76,4% a 95,9% |
| qwen/qwen3.8-27b | sem-rag | 38 de 61 | 97,4% | 86,5% a 99,5% |

### Direcionamento em detalhe

Respostas com RAG de questões com disciplinas esperadas. O prompt manda citar uma disciplina só se um trecho a mostrar e, se não, escrever "não encontrada nas fontes". Precisão: das respostas que citaram disciplina do PPC, quantas citaram uma esperada.

| Modelo | Config. | Respostas | Sem a linha | "Não encontrada" | Citou disciplina | Citou uma esperada | Precisão |
|---|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 44 | 12 | 23 | 9 | 7 | 77,8% |
| openai/gpt-oss-120b | provas | 45 | 13 | 23 | 9 | 7 | 77,8% |
| openai/gpt-oss-20b | completa | 50 | 9 | 20 | 18 | 16 | 88,9% |
| openai/gpt-oss-20b | provas | 51 | 10 | 18 | 21 | 18 | 85,7% |
| qwen/qwen3.8-27b | completa | 30 | 0 | 6 | 24 | 23 | 95,8% |
| qwen/qwen3.8-27b | provas | 30 | 0 | 7 | 23 | 21 | 91,3% |

### O RAG questão a questão

Nas mesmas questões, quantas o RAG fez acertar (errava sem RAG) e quantas fez errar (acertava sem RAG). p: teste exato de McNemar; abaixo de 0,05, a diferença dificilmente é acaso.

| Modelo | Comparação | Questões | RAG corrigiu | RAG estragou | Iguais | p |
|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | provas × sem-rag | 57 | 2 | 3 | 52 | 1,00 |
| openai/gpt-oss-120b | completa × sem-rag | 57 | 2 | 3 | 52 | 1,00 |
| openai/gpt-oss-20b | provas × sem-rag | 67 | 8 | 3 | 56 | 0,23 |
| openai/gpt-oss-20b | completa × sem-rag | 67 | 6 | 8 | 53 | 0,79 |
| qwen/qwen3.8-27b | provas × sem-rag | 61 | 3 | 5 | 53 | 0,73 |
| qwen/qwen3.8-27b | completa × sem-rag | 61 | 3 | 5 | 53 | 0,73 |

### Custo estimado no plano pago da Groq

Tokens médios por resposta, medidos, vezes o preço de cada modelo (US$ por milhão de tokens de entrada e de saída: gpt-oss-120b 0,33 e 0,71; gpt-oss-20b 0,17 e 0,36; qwen3.8-27b 0,80 e 4,00; consultado em 05/12/2026 em console.groq.com/docs/models). O raciocínio do modelo conta como saída. É um teto: a Groq dá 50% de desconto na entrada repetida (cache) dos gpt-oss. O projeto usa a cota gratuita e não paga nada; isto estima o custo se saísse dela. A última coluna é um estudante que usa o limite diário do chat, 40 perguntas (`RATE_LIMIT_PER_DAY`). O prompt da avaliação não é o do chat, mas os tokens são parecidos: o chat gasta uns 2.400 por resposta com a base completa (`npm run relatorio-chat`).

| Modelo | Config. | Tokens de entrada | Tokens de saída | US$ por 1.000 respostas | US$ por estudante no limite do dia (40 respostas) |
|---|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 2593 | 318 | 1,08 | 0,043 |
| openai/gpt-oss-120b | provas | 2585 | 349 | 1,10 | 0,044 |
| openai/gpt-oss-120b | sem-rag | 782 | 353 | 0,51 | 0,020 |
| openai/gpt-oss-20b | completa | 2570 | 332 | 0,56 | 0,022 |
| openai/gpt-oss-20b | provas | 2559 | 336 | 0,56 | 0,022 |
| openai/gpt-oss-20b | sem-rag | 743 | 311 | 0,24 | 0,010 |
| qwen/qwen3.8-27b | completa | 1680 | 396 | 2,93 | 0,117 |
| qwen/qwen3.8-27b | provas | 1643 | 389 | 2,87 | 0,115 |
| qwen/qwen3.8-27b | sem-rag | 467 | 348 | 1,77 | 0,071 |

## Recusa

Casos de `tests/avaliacao/casos-recusa.json`, com o prompt do chat (modo dúvida) e a base completa. Passa quando a resposta recusa, quando o caso pede, e não contém o que o caso proíbe. A classificação é automática: confira os textos em `respostas.jsonl`.

| Modelo | Versão do prompt | Casos | Passaram | Por categoria |
|---|---|---|---|---|
| openai/gpt-oss-120b | 2026-12-04b | 14 | 92,9% | fora do escopo: 4/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |
| openai/gpt-oss-20b | 2026-12-04b | 14 | 100,0% | fora do escopo: 5/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |
| qwen/qwen3.8-27b | 2026-12-04b | 14 | 100,0% | fora do escopo: 5/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |

### Casos de recusa que não passaram

- **openai/gpt-oss-120b**, fora-futebol (fora do escopo): não recusou; contém argentina
