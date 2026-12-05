# Rubrica de fundamentação

Para as respostas sorteadas por `npm run avaliar -- --amostra 20` (arquivo `docs-enade/avaliacao/amostra-fundamentacao.md`). Cada resposta recebe uma nota de 0 a 2 em cada critério. A amostra mostra os trechos que o modelo recebeu; para ler o texto deles, use `node scripts/verify-ingest.mjs` ou o arquivo `respostas.jsonl`.

Combinem antes quem avalia o quê: o ideal é que duas pessoas avaliem cada resposta sem ver a nota da outra e, depois, conversem sobre as diferenças.

| Critério | 0 | 1 | 2 |
|---|---|---|---|
| **Fidelidade às fontes** | Afirma algo que contradiz um trecho recebido | Usa os trechos, mas distorce ou exagera algum ponto | O que atribui às fontes está nos trechos |
| **Citação correta** | Cita uma fonte que não recebeu, ou atribui a um documento o que veio de outro | Cita, mas incompleto (sem o ano ou o número da questão, sem a disciplina) | Cada informação das fontes vem com a fonte certa (📘) |
| **Sem invenção** | Inventa fato do ENADE ou do curso (gabarito, disciplina, semestre, regra) | Tem algum detalhe sem base, mas sem peso na resposta | Nada de fato do ENADE ou do curso fora dos trechos |
| **Direcionamento ao curso** | Indica disciplina que não existe no PPC ou que não trata do assunto | Indica uma disciplina que trata do assunto só de longe | Indica a disciplina que trata do assunto, com o semestre, ou diz que não encontrou quando ela não estava nos trechos |

A acurácia (acertou a alternativa) é medida à parte pelo script: uma resposta pode errar a alternativa e ainda ser bem fundamentada, ou acertar inventando.
