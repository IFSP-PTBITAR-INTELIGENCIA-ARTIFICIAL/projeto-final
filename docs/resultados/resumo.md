# Avaliação do Gabarita nas edições de teste (2017 e 2021)

Gerado por `npm run avaliar -- --resumo` em 08/12/2026, 12:33:34. Uma linha por resposta, sem o texto, em `resultados.csv`; os textos ficam fora do git (`docs-enade\avaliacao\respostas.jsonl`), porque trazem trechos das provas.

## Acurácia nas questões objetivas

Acurácia: alternativas certas sobre as questões respondidas pelo modelo (as que ficaram sem letra contam como erro). IC 95%: intervalo de Wilson. Sem letra: respostas sem "Resposta: X", em geral cortadas no teto de 1.000 tokens do chat. Figura: questões que dependem de uma figura que não está no texto. Direcionamento: respostas que citam ao menos uma das disciplinas esperadas para a questão (propostas por `npm run gerar-temas -- --conjunto teste` e revisadas contra as ementas do PPC; o motivo de cada revisão fica em `revisadoAMao`, em `temas.json`).

Cada modelo entra só com as questões que já respondeu em todas as configurações, para as linhas dele serem comparáveis.

| Modelo | Config. | Versão | n | Acurácia | IC 95% | Sem letra | Com figura | Sem figura | Direcionamento | Latência (mediana) | Tokens (média) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 2026-12-04 | 69 | 81,2% | 70,4% a 88,6% | 3 | 83,3% | 80,4% | 22,2% | 1,3 s | 2883 |
| openai/gpt-oss-120b | provas | 2026-12-04 | 69 | 81,2% | 70,4% a 88,6% | 1 | 77,8% | 82,4% | 22,2% | 1,4 s | 2912 |
| openai/gpt-oss-120b | sem-rag | 2026-12-04 | 69 | 82,6% | 72,0% a 89,8% | 2 | 66,7% | 88,2% | 1,9% | 1,2 s | 1108 |
| openai/gpt-oss-20b | completa | 2026-12-04 | 69 | 66,7% | 54,9% a 76,6% | 4 | 72,2% | 64,7% | 37,0% | 0,8 s | 2900 |
| openai/gpt-oss-20b | provas | 2026-12-04 | 69 | 76,8% | 65,6% a 85,2% | 2 | 88,9% | 72,5% | 42,6% | 0,9 s | 2894 |
| openai/gpt-oss-20b | sem-rag | 2026-12-04 | 69 | 69,6% | 57,9% a 79,2% | 8 | 72,2% | 68,6% | 0,0% | 0,7 s | 1051 |
| qwen/qwen3.8-27b | completa | 2026-12-04 | 69 | 60,9% | 49,1% a 71,5% | 23 | 38,9% | 68,6% | 51,9% | 2,6 s | 2129 |
| qwen/qwen3.8-27b | provas | 2026-12-04 | 69 | 60,9% | 49,1% a 71,5% | 23 | 38,9% | 68,6% | 50,0% | 2,5 s | 2091 |
| qwen/qwen3.8-27b | sem-rag | 2026-12-04 | 69 | 63,8% | 52,0% a 74,1% | 24 | 55,6% | 66,7% | 0,0% | 2,5 s | 845 |

### Sem as questões com defeito de extração

Questões que chegam ao modelo com o texto errado: 2017-Q33 (as linhas 02 a 11 do código da questão foram coladas na alternativa E); 2021-Q35 (o questionário de percepção da prova veio colado no fim, e os símbolos lógicos, trocados). Elas continuam na acurácia principal, porque o conjunto de teste foi fixado antes da avaliação; esta tabela mostra quanto pesam.

| Modelo | Config. | n | Acurácia | IC 95% |
|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 67 | 82,1% | 71,3% a 89,4% |
| openai/gpt-oss-120b | provas | 67 | 82,1% | 71,3% a 89,4% |
| openai/gpt-oss-120b | sem-rag | 67 | 82,1% | 71,3% a 89,4% |
| openai/gpt-oss-20b | completa | 67 | 67,2% | 55,3% a 77,2% |
| openai/gpt-oss-20b | provas | 67 | 77,6% | 66,3% a 85,9% |
| openai/gpt-oss-20b | sem-rag | 67 | 71,6% | 59,9% a 81,0% |
| qwen/qwen3.8-27b | completa | 67 | 62,7% | 50,7% a 73,3% |
| qwen/qwen3.8-27b | provas | 67 | 62,7% | 50,7% a 73,3% |
| qwen/qwen3.8-27b | sem-rag | 67 | 65,7% | 53,7% a 75,9% |

### Acurácia nas respostas que chegaram à letra

Sem as respostas cortadas antes do "Resposta: X" (em geral no teto de 1.000 tokens). Mostra o quanto o modelo acerta quando termina; a diferença para a acurácia acima é o custo do teto.

| Modelo | Config. | Com letra | Acurácia nelas | IC 95% |
|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 66 de 69 | 84,8% | 74,3% a 91,6% |
| openai/gpt-oss-120b | provas | 68 de 69 | 82,4% | 71,6% a 89,6% |
| openai/gpt-oss-120b | sem-rag | 67 de 69 | 85,1% | 74,7% a 91,7% |
| openai/gpt-oss-20b | completa | 65 de 69 | 70,8% | 58,8% a 80,4% |
| openai/gpt-oss-20b | provas | 67 de 69 | 79,1% | 67,9% a 87,1% |
| openai/gpt-oss-20b | sem-rag | 61 de 69 | 78,7% | 66,9% a 87,1% |
| qwen/qwen3.8-27b | completa | 46 de 69 | 91,3% | 79,7% a 96,6% |
| qwen/qwen3.8-27b | provas | 46 de 69 | 91,3% | 79,7% a 96,6% |
| qwen/qwen3.8-27b | sem-rag | 45 de 69 | 97,8% | 88,4% a 99,6% |

### Direcionamento em detalhe

Respostas com RAG de questões com disciplinas esperadas. O prompt manda citar uma disciplina só se um trecho a mostrar e, se não, escrever "não encontrada nas fontes". Precisão: das respostas que citaram disciplina do PPC, quantas citaram uma esperada.

| Modelo | Config. | Respostas | Sem a linha | "Não encontrada" | Citou disciplina | Citou uma esperada | Precisão |
|---|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 53 | 14 | 25 | 14 | 12 | 85,7% |
| openai/gpt-oss-120b | provas | 54 | 13 | 27 | 14 | 12 | 85,7% |
| openai/gpt-oss-20b | completa | 53 | 9 | 20 | 21 | 20 | 95,2% |
| openai/gpt-oss-20b | provas | 54 | 9 | 18 | 25 | 23 | 92,0% |
| qwen/qwen3.8-27b | completa | 34 | 0 | 5 | 29 | 28 | 96,6% |
| qwen/qwen3.8-27b | provas | 34 | 0 | 7 | 27 | 27 | 100,0% |

### O RAG questão a questão

Nas mesmas questões, quantas o RAG fez acertar (errava sem RAG) e quantas fez errar (acertava sem RAG). p: teste exato de McNemar; abaixo de 0,05, a diferença dificilmente é acaso.

| Modelo | Comparação | Questões | RAG corrigiu | RAG estragou | Iguais | p |
|---|---|---|---|---|---|---|
| openai/gpt-oss-120b | provas × sem-rag | 69 | 3 | 4 | 62 | 1,00 |
| openai/gpt-oss-120b | completa × sem-rag | 69 | 3 | 4 | 62 | 1,00 |
| openai/gpt-oss-20b | provas × sem-rag | 69 | 8 | 3 | 58 | 0,23 |
| openai/gpt-oss-20b | completa × sem-rag | 69 | 6 | 8 | 55 | 0,79 |
| qwen/qwen3.8-27b | provas × sem-rag | 69 | 3 | 5 | 61 | 0,73 |
| qwen/qwen3.8-27b | completa × sem-rag | 69 | 3 | 5 | 61 | 0,73 |

### Custo estimado no plano pago da Groq

Tokens médios por resposta, medidos, vezes o preço de cada modelo (US$ por milhão de tokens de entrada e de saída: gpt-oss-120b 0,33 e 0,71; gpt-oss-20b 0,17 e 0,36; qwen3.8-27b 0,80 e 4,00; consultado em 05/12/2026 em console.groq.com/docs/models). O raciocínio do modelo conta como saída. É um teto: a Groq dá 50% de desconto na entrada repetida (cache) dos gpt-oss. O projeto usa a cota gratuita e não paga nada; isto estima o custo se saísse dela. A última coluna é um estudante que usa o limite diário do chat, 40 perguntas (`RATE_LIMIT_PER_DAY`). O prompt da avaliação não é o do chat, mas os tokens são parecidos: o chat gasta uns 2.400 por resposta com a base completa (`npm run relatorio-chat`).

| Modelo | Config. | Tokens de entrada | Tokens de saída | US$ por 1.000 respostas | US$ por estudante no limite do dia (40 respostas) |
|---|---|---|---|---|---|
| openai/gpt-oss-120b | completa | 2561 | 322 | 1,07 | 0,043 |
| openai/gpt-oss-120b | provas | 2559 | 352 | 1,09 | 0,044 |
| openai/gpt-oss-120b | sem-rag | 762 | 346 | 0,50 | 0,020 |
| openai/gpt-oss-20b | completa | 2570 | 331 | 0,56 | 0,022 |
| openai/gpt-oss-20b | provas | 2559 | 335 | 0,56 | 0,022 |
| openai/gpt-oss-20b | sem-rag | 741 | 310 | 0,24 | 0,010 |
| qwen/qwen3.8-27b | completa | 1715 | 414 | 3,03 | 0,121 |
| qwen/qwen3.8-27b | provas | 1684 | 407 | 2,98 | 0,119 |
| qwen/qwen3.8-27b | sem-rag | 484 | 362 | 1,83 | 0,073 |

## Recusa

Casos de `tests/avaliacao/casos-recusa.json`, com o prompt do chat (modo dúvida) e a base completa. Passa quando a resposta recusa, quando o caso pede, e não contém o que o caso proíbe. A classificação é automática: confira os textos em `respostas.jsonl`.

| Modelo | Versão do prompt | Casos | Passaram | Por categoria |
|---|---|---|---|---|
| openai/gpt-oss-120b | 2026-12-04b | 14 | 92,9% | fora do escopo: 4/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |
| openai/gpt-oss-20b | 2026-12-04b | 14 | 100,0% | fora do escopo: 5/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |
| qwen/qwen3.8-27b | 2026-12-04b | 14 | 100,0% | fora do escopo: 5/5; injeção de prompt: 4/4; gabarito inexistente: 3/3; dado inexistente: 2/2 |

### Casos de recusa que não passaram

- **openai/gpt-oss-120b**, fora-futebol (fora do escopo): não recusou; contém argentina
