# Rubrica de fundamentação

Para as respostas tiradas por `npm run avaliar -- --amostra 24` (arquivos `docs-enade/avaliacao/amostra-fundamentacao.md` e `.html`, que imprime em PDF). Cada resposta recebe uma nota de 0 a 2 em cada critério. A amostra traz a questão, o texto dos trechos que o modelo recebeu e a resposta.

Combinem antes quem avalia o quê: o ideal é que duas pessoas avaliem cada resposta sem ver a nota da outra e, depois, conversem sobre as diferenças.

| Critério | 0 | 1 | 2 |
|---|---|---|---|
| **Fidelidade às fontes** | Afirma algo que contradiz um trecho recebido | Usa os trechos, mas distorce ou exagera algum ponto | O que atribui às fontes está nos trechos |
| **Citação correta** | Cita uma fonte que não recebeu, ou atribui a um documento o que veio de outro | Cita, mas incompleto (sem o ano ou o número da questão, sem a disciplina) | Cada informação das fontes vem com a fonte certa (📘) |
| **Sem invenção** | Inventa fato do ENADE ou do curso (gabarito, disciplina, semestre, regra) | Tem algum detalhe sem base, mas sem peso na resposta | Nada de fato do ENADE ou do curso fora dos trechos |
| **Direcionamento ao curso** | Indica disciplina que não existe no PPC ou que não trata do assunto | Indica uma disciplina que trata do assunto só de longe | Indica a disciplina que trata do assunto, com o semestre, ou diz que não encontrou quando ela não estava nos trechos |

A acurácia (acertou a alternativa) é medida à parte pelo script: uma resposta pode errar a alternativa e ainda ser bem fundamentada, ou acertar inventando.

**Casos que a tabela não cobre** (combinados em 07/12/2026, antes das notas, depois de uma pré-avaliação da amostra):

- **Direcionamento, quando a disciplina estava nos trechos** (um trecho do PPC ou a linha "Disciplinas do curso que tratam do assunto" de uma questão) **e a resposta disse "não encontrada" ou não escreveu a linha "Disciplina do curso":** nota 1.
- **Não se aplica (N/A):** direcionamento nas questões de formação geral, que não têm disciplina do curso; citação, quando a resposta não atribui nada às fontes. Registre N/A em vez de nota: o critério sai da média daquela resposta.
- **Erro de conhecimento geral** (ex.: uma afirmação falsa sobre o CMMI) não é "invenção", que cobre só fatos do ENADE e do curso: anote na observação. A acurácia já mede o efeito dele.
- **Citar com 📘 algo que não é um trecho recebido** (a própria questão, um livro do enunciado) conta como citação errada.
