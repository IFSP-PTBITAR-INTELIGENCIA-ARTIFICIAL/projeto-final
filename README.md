# Gabarita: assistente de estudos para o ENADE

No ar em **https://gabarita-ifsp.vercel.app**.

Projeto final da disciplina de Inteligência Artificial (PTBITAR) do IFSP Câmpus Pirituba. É um chat que ajuda estudantes de Análise e Desenvolvimento de Sistemas (ADS) a estudar para o ENADE:

- responde dúvidas sobre questões de provas anteriores e explica o raciocínio;
- treina com questões reais e confere a resposta com o **gabarito oficial** (que vem dos dados, e não da opinião do modelo);
- indica em quais disciplinas do curso, segundo o PPC, o conteúdo é trabalhado.

As respostas se baseiam em documentos indexados (RAG): provas e gabaritos anteriores do ENADE e o Projeto Pedagógico do Curso. O projeto também mede, com métricas, o quanto o assistente acerta, se indica a disciplina certa do curso e se sabe recusar o que está fora das fontes.

A arquitetura técnica foi reaproveitada do [CultivAI](https://github.com/Grupo-CultivAI/prototipo), projeto de extensão do mesmo câmpus. O tema, a base de documentos, os objetivos e a avaliação são novos.

O relatório técnico está em [`docs/relatorio.md`](docs/relatorio.md), e os resultados da avaliação, em [`docs/resultados/`](docs/resultados/).

## Integrantes

- Eduarda Cristovão Pereira da Silva
- Julia Vilela Araujo da Silva
- Julio Pereira Martin
- Rogerio dos Santos Barbosa

## Situação

O assistente é aberto a todos, a qualquer hora, sem cadastro (ver [Acesso e limites](#acesso-e-limites)).

A base está indexada (ver [A base do chat](#a-base-do-chat)): as 120 questões de 2008, 2011 e 2014, cada uma com o gabarito oficial ou o padrão de resposta, as 40 disciplinas do PPC, o texto do PPC, a portaria do INEP de 2026 com as diretrizes da prova de ADS o guia do IFSP com as datas e regras do ENADE 2026 e a página do gov.br sobre fazer o Enade (documentos do dia da prova, dispensa, resultados). O limiar de relevância foi medido de novo com essa base.

O chat tem três modos (ver [Os modos do chat](#os-modos-do-chat)): tirar dúvida, explicar uma questão e treinar com questões reais.

A avaliação completa já rodou nos três modelos (ver [Avaliação](#avaliação) e `docs/resultados/resumo.md`): acurácia, direcionamento ao curso, recusa, latência e tokens nas edições de teste (2017 e 2021), que ficam fora da base. As disciplinas esperadas de cada questão de teste (o gabarito do direcionamento) foram revisadas contra as ementas do PPC. A fundamentação, que depende de ler uma amostra de respostas com uma rubrica, não chegou a ser avaliada: a amostra e a rubrica estão prontas.

A base foi montada em 2026: tem as provas de 2008, 2011 e 2014 e as orientações do ENADE 2026, mas não a prova de 2026, aplicada em 29/11/2026. Ela e as edições seguintes entram pelos mesmos scripts, sem mudar o código (ver [Atualizar a base para as próximas edições](#atualizar-a-base-para-as-próximas-edições)).

## Stack

- **Next.js 16** (App Router) + React 19, hospedado na Vercel
- **MongoDB** (Atlas) via `mongoose`: conversas e o registro de cada resposta (fontes, modelo, tokens, tempo)
- **Sem login:** cada navegador recebe um código aleatório num cookie httpOnly (`src/lib/visitante.ts`)
- **RAG:**
  - [Pinecone Inference](https://docs.pinecone.io/guides/index-data/create-an-index#embedding-models): embeddings `llama-text-embed-v2`, 768 dimensões (`src/lib/embeddings.mjs`)
  - [Pinecone](https://www.pinecone.io): banco vetorial, namespace `enade-llama`
  - [Groq](https://groq.com): geração, numa fila `gpt-oss-120b` → `gpt-oss-20b` → `qwen3.8-27b` (`src/lib/modelos.ts`). Se um falha, passa do limite ou demora mais de 20 s, o próximo responde
- **Extração dos PDFs:** `unpdf`

## Arquitetura

```
src/
  app/
    (app)/                  → telas com o menu lateral
      page.js                 página inicial
      privacidade/            aviso de privacidade
      chatbot/                o chat
    api/
      llm/                    POST → identifica o visitante, aplica os limites de uso e orquestra o RAG
      chat/history/           GET → mensagens da conversa; DELETE → apaga a conversa
      chat/avaliacao/         POST → 👍/👎 numa resposta
      conversas/              GET → lista; POST → nova conversa
    componentes/            → catálogo do design system (só no npm run dev)
  components/ui/            → design system (ver docs/design-system.md)
  lib/
    embeddings.mjs            modelo, namespace e limiar da busca
    base.ts                   acesso ao Pinecone: busca por assunto, leitura pelo id e sorteio
    modos.ts                  os modos do chat (dúvida, explicar questão, treino)
    questoes.ts               questões: achar pelo número, mostrar no treino, ler a resposta
    modelos.ts                fila de modelos de linguagem
    prompt.ts                 instruções da IA por modo, com versão (VERSAO_DO_PROMPT)
    documentos.json           catálogo das fontes: arquivo → título e link
    visitante.ts              cookie anônimo que liga o navegador às conversas
    limites.ts                limites por visitante e por rede, e as mensagens de limite
    marca.js                  nome do app e email de contato
scripts/
  gerar-temas.mjs           → tema, palavras-chave e disciplinas de cada questão, para a busca (docs-enade/dados/temas.json)
  ingerir-base.mjs          → monta a base do chat no Pinecone (questões, disciplinas, PPC, portaria, guia do ENADE 2026 e página do gov.br)
  ocr-pdf.ps1               → texto de um PDF com a camada de texto corrompida (só Windows)
  extrair-texto-pdf.py      → texto das provas e padrões de resposta, com as colunas na ordem e as fontes decodificadas
  extrair-questoes.mjs      → provas em questões, com gabarito e padrão de resposta (docs-enade/dados/questoes.json)
  extrair-disciplinas.mjs   → planos de ensino do PPC em disciplinas (docs-enade/dados/disciplinas.json)
  verify-ingest.mjs         → consulta avulsa ao Pinecone
  test-integrations.mjs     → testa embeddings, Pinecone e Groq
  relatorio-chat.mjs        → cota da IA, versões do prompt, respostas com 👎 e perguntas com pouca cobertura
  avaliar.mjs               → módulo de avaliação nas edições de teste (2017 e 2021)
docs/
  relatorio.md              → relatório técnico
  resultados/               → resumo e tabela da avaliação (gerados por npm run avaliar -- --resumo)
  design-system.md          → componentes e tokens da interface
tests/                      → verificação da base, acessibilidade e cores (ver tests/README.md)
  avaliacao/                → casos de recusa e rubrica de fundamentação da avaliação
docs-enade/                 → PDFs das provas, gabaritos, padrões de resposta e PPC, baixados à mão (fora do git)
```

### Como o chat responde (`/api/llm`)

1. Identifica o visitante pelo cookie (e cria o cookie na primeira pergunta).
2. Lê do MongoDB as últimas mensagens da conversa aberta, grava a pergunta e confere os limites de uso (ver abaixo).
3. Busca os trechos conforme o modo escolhido (ver abaixo). Cada trecho vai para a IA com o rótulo de onde veio ("ENADE 2014, questão 12"), que ela usa para citar a fonte.
4. Monta o prompt (`src/lib/prompt.ts`), com as instruções do modo: citar a fonte com 📘; fatos do ENADE e do curso só das fontes; o gabarito só o oficial.
5. Envia à fila de modelos e grava a resposta com o modo, as fontes, o maior score da busca, o modelo, os tokens e o tempo de resposta. Algumas respostas do treino (a questão sorteada, avisos) são montadas pelo servidor, sem a IA.

### Os modos do chat

Escolhidos nos botões acima do campo de mensagem (`src/lib/modos.ts`):

- **Tirar dúvida:** gera o embedding da pergunta e busca 6 trechos em toda a base; ficam até 4 com score acima do limiar. Uma pergunta que pede "questão" ou "questões" busca sem o guia do ENADE 2026 e sem a página do gov.br, que falam tanto em "ENADE" que tomavam o lugar das questões. Perguntas curtas de continuação ("e a alternativa C?") são juntadas com a anterior antes da busca; e uma continuação que sozinha não acha nada acima do limiar é buscada de novo junto com a anterior. A resposta tem duas partes: "💡 Explicação geral", com conhecimento geral do modelo quando a pergunta é um conceito de computação que as fontes não explicam, e "📘 Nas provas e no curso", com as questões e as disciplinas ligadas ao assunto. A explicação geral fica marcada como "não vem das fontes" e nunca leva 📘. Fatos do ENADE e do curso só vêm das fontes.
- **Explicar questão:** "questão 23 de 2011" abre a questão pelo id, sem busca; sem o número, busca pelo assunto só entre as questões. A IA recebe a questão, com o gabarito ou o padrão de resposta, e a disciplina do PPC ligada a ela, e explica o gabarito e as outras alternativas. Quando a questão depende de uma figura que não está no texto, o prompt avisa a IA para não reconstruí-la (sem o aviso, ela inventava regras para a conta fechar com o gabarito). Mensagens seguintes sem número continuam na mesma questão.
- **Treinar:** o estudante diz um assunto, ou toca em "Sortear questão". O servidor busca as questões objetivas do assunto (as anuladas ficam de fora), sorteia entre as 3 mais ligadas a ele e a mostra como na prova, sem o tema e sem o gabarito, que fica guardado na conversa, no servidor. A resposta (botões A a E ou "letra C") é conferida pelo servidor, e só então a IA recebe o gabarito e explica. Antes disso, a IA pode dar uma dica, sem receber o gabarito; como às vezes ela entrega a resposta mesmo assim, o servidor confere a dica e, se ela usar uma palavra que só a alternativa correta tem, pede outra. "Outra questão" pula para a próxima e mostra a resposta da pulada. As questões já feitas na conversa não se repetem.

## Acesso e limites

Não há cadastro nem login: qualquer pessoa usa, a qualquer hora. Na primeira pergunta, o navegador recebe um cookie httpOnly com um código aleatório (UUID), que liga as conversas e o limite de perguntas àquele navegador, sem saber quem é a pessoa. Quem apaga os cookies ou troca de navegador começa do zero.

As respostas usam cotas gratuitas divididas entre todos (Groq e Pinecone), por isso há limites:

| Limite | Padrão | Variável | Para quê |
|---|---|---|---|
| Por visitante, por minuto | 4 | `RATE_LIMIT_PER_MINUTE` | segura rajadas |
| Por visitante, por dia | 40 | `RATE_LIMIT_PER_DAY` | divide a cota diária da Groq |
| Por rede (IP), por minuto | 20 | `RATE_LIMIT_IP_PER_MINUTE` | segura scripts que apagam o cookie a cada pergunta |
| Por rede (IP), por dia | 200 | `RATE_LIMIT_IP_PER_DAY` | idem; folgado para uma turma no wi-fi do câmpus |

Os limites diários renovam à meia-noite de Brasília. O limite por rede guarda só um resumo (hash SHA-256) do IP, nunca o IP, e o MongoDB apaga cada registro em 26 horas (`src/models/UsoDaRede.js`). Quando um limite estoura, ou quando a cota gratuita da Groq acaba, o chat mostra um aviso com título, o motivo e quando dá para voltar (textos em `src/lib/limites.ts`).

## Fontes

Os PDFs não ficam no repositório. O site do INEP publica o conteúdo sob [CC BY-ND 3.0](https://creativecommons.org/licenses/by-nd/3.0/deed.pt_BR): o grupo confere as condições de uso antes de publicar qualquer arquivo derivado.

Provas, gabaritos e padrões de resposta do ENADE de ADS ([página do INEP](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enade/provas-e-gabaritos)):

| Ano | Prova | Gabarito | Padrão de resposta |
|---|---|---|---|
| 2021 | [prova](https://download.inep.gov.br/enade/provas_e_gabaritos/2021_PV_tecnologia_analise_desenvolvimento_sistemas.pdf) | [gabarito](https://download.inep.gov.br/enade/provas_e_gabaritos/2021_GB_tecnologia_analise_desenvolvimento_sistemas.pdf) | [padrão](https://download.inep.gov.br/enade/padrao_resposta/2021_tecnologia_em_analise_e_desenvolvimento_de_sistemas.pdf) |
| 2017 | [prova](https://download.inep.gov.br/educacao_superior/enade/provas/2017/41_TEC_ANA_DES_SIS_BAIXA.pdf) | [gabarito](https://download.inep.gov.br/educacao_superior/enade/gabaritos/2017/41_CST_Analise_e_Desenvolvimento_de_Sistemas.pdf) | [padrão](https://download.inep.gov.br/educacao_superior/enade/padrao_resposta/2017/Pad_Resp_CST_em_Analise_e_Desenvolvimento_de_Sistemas.pdf) |
| 2014 | [prova](https://download.inep.gov.br/educacao_superior/enade/provas/2014/40_tecnologia_analise_desenv_sistemas.pdf) | [gabarito](https://download.inep.gov.br/educacao_superior/enade/gabaritos/2014/40_gab_tecnologia_analise_desenv_sistemas.pdf) | [padrão](https://download.inep.gov.br/educacao_superior/enade/padrao_resposta/2014/padrao_resposta_tecnologia_analise_desenv_sistemas.pdf) |
| 2011 | [prova](https://download.inep.gov.br/educacao_superior/enade/provas/2011/ANALISE_E_DESENVOLVIMENTO_DE_SISTEMAS.pdf) | [gabarito](https://download.inep.gov.br/educacao_superior/enade/gabaritos/2011/Enade2011_Gab_Def_Tec_Analise_Des_Sistemas.pdf) | [padrão](https://download.inep.gov.br/educacao_superior/enade/padrao_resposta/2011/TECNOLOGIA_EM_ANALISE_DESENVOLVIMENTO_SISTEMAS.pdf) |
| 2008 | [prova](https://download.inep.gov.br/download/Enade2008_RNP/TECNOLOGIA_DESENVOLVIMENTO_SISTEMAS.pdf) | [gabarito](https://download.inep.gov.br/download/Enade2008_RNP/GABARITO_TECNOLOGIA_EM_ANALISE_DESENVOLVIMENTO_SISTEMAS.pdf) | [padrão](https://download.inep.gov.br/download/Enade2008_RNP/PADRAO_DE_RESPOSTA_DE_TECNOLOGIA_EM_ANALISE_DESENVOLVIMENTO_SISTEMAS.pdf) |

As páginas de 2024 e 2025 do INEP não têm ADS. Links conferidos em 02/12/2026.

**Edições de teste:** 2017 e 2021 ficam fora do índice e servem só para a avaliação; 2008, 2011 e 2014 entram na base. Assim a avaliação mede se o assistente generaliza para questões que ele não viu, em vez de repetir uma questão indexada.

**PPC:** a versão de 2023 do PPC de ADS do câmpus Pirituba, recebida do grupo (`docs-enade/ppc/`). O [PPC publicado no site do câmpus](https://ptb.ifsp.edu.br/images/documentos/PPC-ADS.pdf) é uma versão anterior e não é usado.

Organização local de `docs-enade/`:

```
docs-enade/
  provas/                          2008, 2011, 2014, 2017, 2021 (PDF e o .txt gerado ao lado)
  gabaritos/
  padrao-respostas-discursivas/    (PDF e .txt)
  ppc/                             PPC de 2023 (PDF e o .txt do OCR)
  dados/                           questoes.json e disciplinas.json, gerados pelos scripts abaixo
  Portaria-inep-169-2026-04-14.pdf
  Guia-Enade-2026-concluintes-IFSP.pdf   guia orientativo do IFSP para os concluintes (recebido do professor)
  govbr-fazer-o-enade.txt                texto da página do gov.br "Fazer o Enade" (ver abaixo)
```

### Preparando os dados

Os PDFs não dão texto limpo direto: as provas têm duas colunas, as de 2014 e 2017 usam fontes sem o mapa de caracteres (a extração devolve "Ă" no lugar de "a"), a questão 31 de 2021 é imagem e o PPC é todo digitalizado. Os passos abaixo geram, ao lado de cada PDF, um `.txt` com as páginas separadas por form feed, que a ingestão e os extratores usam no lugar do PDF. Tudo isso fica fora do git, como os PDFs.

Precisa de **Windows** (a decodificação usa as fontes Calibri e Courier New instaladas, e o OCR usa o do Windows) e de **Python 3.10+**:

```bash
python -m pip install pdfminer.six fonttools

# 1. OCR do que é imagem: o PPC inteiro e a prova de 2021 (do .ocr.txt, o passo 2 usa só as páginas sem texto)
powershell -File scripts/ocr-pdf.ps1 -Pdf "docs-enade/ppc/PPC - PLANO PEDAGÓGICO DE CURSO.pdf" -Saida "docs-enade/ppc/PPC - PLANO PEDAGÓGICO DE CURSO.txt"
powershell -File scripts/ocr-pdf.ps1 -Pdf docs-enade/provas/2021_PV_tecnologia_analise_desenvolvimento_sistemas.pdf -Saida docs-enade/provas/2021_PV_tecnologia_analise_desenvolvimento_sistemas.ocr.txt

# 2. Texto das provas e dos padrões de resposta (os gabaritos são lidos direto do PDF)
python scripts/extrair-texto-pdf.py docs-enade/provas/*.pdf docs-enade/padrao-respostas-discursivas/*.pdf

# 3. Questões e disciplinas
npm run extrair-questoes      # → docs-enade/dados/questoes.json
npm run extrair-disciplinas   # → docs-enade/dados/disciplinas.json

# 4. Tema de cada questão (usa a cota da Groq; rodar de novo só gera o que falta)
npm run gerar-temas           # → docs-enade/dados/temas.json
```

Cada extrator termina com um relatório do que achou e do que precisa de revisão à mão.

**`questoes.json`**: 200 questões (40 por edição: 35 objetivas e 5 discursivas). Cada uma traz edição, número, tipo, componente (formação geral ou específico), conjunto (`indice` ou `teste`), enunciado, alternativas, gabarito oficial (ou anulada) e padrão de resposta das discursivas. O campo `revisar` aponta o que conferir no PDF: alternativas em figura ou em código, que não se separam do enunciado, e as questões que vêm do OCR. As discursivas 9 e 10 de 2008 (formação geral) não têm padrão de resposta no arquivo do INEP.

**`disciplinas.json`**: as 40 disciplinas obrigatórias do PPC, com código, semestre, aulas, uso de laboratório, conhecimentos essenciais, ementa, objetivos, conteúdo programático e bibliografias. Nome, código, semestre e aulas vêm da estrutura curricular, copiada no script; o resto vem do OCR e pode ter erros de leitura.

**`temas.json`**: para cada uma das 120 questões do índice, um modelo da Groq (`openai/gpt-oss-120b`) escreve o tema em uma frase, palavras-chave com siglas e sinônimos e até 3 disciplinas do PPC que tratam do assunto. O modelo não recebe o gabarito e as instruções pedem para não resolver a questão, mas quando a questão pergunta "que conceito é esse?" o conceito é o próprio assunto e aparece no tema (herança na 12 de 2008, plano de contingência na 12 de 2014): não mostre o tema ao estudante antes da resposta, como o gabarito. Serve para a busca achar a questão pelo assunto mesmo quando o texto dela é quase todo figura ou código: a de terceira forma normal de 2011 é, no texto extraído, uma lista de entidades e colunas, sem a palavra "normalização". As disciplinas ligadas também aparecem nas respostas, então vale conferir: uma entrada corrigida à mão leva o campo `revisadoAMao` com o motivo, e rodar o script de novo não a sobrescreve (ele só refaz questões com o texto mudado). A 23 de 2011 já foi corrigida: o modelo a tinha ligado também a Estruturas de Dados, que não trata de normalização.

### A base do chat

`npm run ingerir` monta a base no Pinecone, no namespace `enade-llama`. Sem opções, só mostra o que seria gravado e não gasta cota; `npm run ingerir -- --gravar` gera os embeddings e grava; com `--tipo guia` (ou outro tipo), grava só os trechos daquele tipo, sem gerar de novo os vetores dos outros. Precisa dos JSON acima e do `.txt` do PPC (sem `temas.json`, grava as questões sem o tema e avisa). Rode de novo sempre que eles mudarem: cada trecho tem um id fixo, então gravar de novo sobrescreve, e o que deixou de existir é apagado.

| Trechos | Quantos | Rótulo (o que a IA usa para citar) |
|---|---|---|
| Questões de 2008, 2011 e 2014, uma por trecho, com tema, palavras-chave e disciplinas ligadas, alternativas e gabarito oficial ou padrão de resposta | 120 | "ENADE 2014, questão 12" |
| Disciplinas do PPC, uma por trecho, e a matriz curricular (as disciplinas de cada semestre) | 41 | "PPC do curso de ADS do IFSP Pirituba, disciplina Estruturas de Dados" |
| Resto do PPC (perfil do egresso, objetivos, avaliação, estágio...), em trechos de frases inteiras | 166 | "PPC do curso de ADS do IFSP Pirituba" |
| Portaria INEP nº 169/2026, com as diretrizes da prova de ADS a partir de 2026 | 6 | "Portaria INEP nº 169/2026" |
| Guia orientativo do IFSP para os concluintes do ENADE 2026 (questionário, data e horário da prova, o que levar, dispensa), um trecho por assunto. O quadro de prazos da página 3 é imagem e vai transcrito no script. A data e o horário da prova vão no cabeçalho dos trechos (menos o primeiro), para "quando é o enade?" sempre achar a data. A avaliação não o usa: entrou depois de ela começar | 9 | "Guia orientativo do IFSP para os estudantes concluintes, ENADE 2026" |
| Página do gov.br "Fazer o Enade", do Inep: o Cartão de Confirmação e os documentos do dia da prova, e a dispensa, os resultados e os gabaritos. Ficam de fora as partes que o guia já cobre e as de Licenciatura e Enamed. Também fora da avaliação | 2 | "Página do gov.br \"Fazer o Exame Nacional de Desempenho dos Estudantes (Enade)\", do Inep" |

Ficam de fora as edições de teste (2017 e 2021), a matriz curricular em imagem (ilegível no OCR), a equipe de trabalho do PPC (nomes e currículos de pessoas) e as listas de legislação e referências. O índice do Pinecone é compartilhado com outro projeto, que usa outro namespace; o script só lê e apaga ids do próprio formato, no próprio namespace.

O título e o link de cada documento, que aparecem nas fontes da resposta, ficam em `src/lib/documentos.json`.

A página do gov.br ([Fazer o Exame Nacional de Desempenho dos Estudantes](https://www.gov.br/pt-br/servicos/fazer-o-exame-nacional-de-desempenho-dos-estudantes)) entra como texto: `docs-enade/govbr-fazer-o-enade.txt` tem o texto da página copiado do navegador, uma linha por item, com a URL e a data em que foi salvo no começo. Se a página mudar, salve de novo e rode `npm run ingerir -- --gravar --tipo guia`; o script avisa se não achar o começo de uma das partes.

### Atualizar a base para as próximas edições

A base foi montada em 2026: tem as provas de 2008, 2011 e 2014 e as orientações do ENADE 2026, mas não a prova de 2026, aplicada em 29/11/2026; a página inicial avisa isso ao estudante. Nada no código depende de uma edição específica: cada edição nova é uma rodada dos mesmos scripts, e a de 2026 é a primeira a entrar assim.

**Uma prova nova** (a de ADS não é anual; entra quando o INEP publica a prova e o gabarito):

1. Baixe do INEP a prova, o gabarito e o padrão de resposta das discursivas para `docs-enade/provas`, `docs-enade/gabaritos` e `docs-enade/padrao-respostas-discursivas`, com o ano no nome, como os que já estão lá: os scripts acham as edições pelo ano no nome do arquivo.
2. Gere o `.txt` (`python scripts/extrair-texto-pdf.py ...`, com OCR se houver página em imagem) e rode `npm run extrair-questoes`. Confira o que o relatório do extrator marca para revisão: alternativas em figura ou código, questões do OCR. Se o INEP mudar o layout da prova, o extrator pode precisar de ajuste, como já precisou para as fontes de 2014 e 2017. A edição nova entra no conjunto `indice`; as de teste são as de `EDICOES_DE_TESTE` em `scripts/extrair-questoes.mjs` (2017 e 2021).
3. `npm run gerar-temas` gera tema, palavras-chave e disciplinas só das questões novas (as antigas e as revisadas à mão não mudam). Revise as disciplinas.
4. `npm run ingerir` mostra o que mudaria; `npm run ingerir -- --gravar` grava. Os ids são fixos: gravar de novo sobrescreve os trechos que já existem, sem duplicar, e `--tipo questao` limita a gravação às questões.
5. Ponha em `tests/casos-verificacao.json` um caso com uma questão da edição nova e rode `npm run verificar-base` para conferir se ela é achada e se o limiar de 0,25 ainda separa as perguntas de estudo das de fora do tema.

**As orientações de cada ano** (data da prova, questionário do estudante, documentos): troque o guia do IFSP e o texto da página do gov.br pelos do ano e rode `npm run ingerir -- --gravar --tipo guia`. O script para com erro se a data ou o horário da prova mudarem sem o cabeçalho dos trechos ser corrigido, para o chat não responder a data velha. Uma portaria nova do INEP com as diretrizes da prova entra do mesmo jeito.

**Um PPC novo:** OCR do PDF, `npm run extrair-disciplinas` (a estrutura curricular, copiada no script, precisa ser atualizada) e `npm run gerar-temas` de novo, porque as disciplinas ligadas às questões mudam.

**Os títulos e links** que aparecem nas fontes de cada resposta ficam em `src/lib/documentos.json`; documento novo precisa de uma entrada ali.

**E 2017 e 2021**, agora que a avaliação terminou, podem ir para a base (80 questões a mais): basta tirá-las de `EDICOES_DE_TESTE` e refazer os passos 2 a 5. Uma avaliação futura precisaria então de outro conjunto de teste, como a próxima prova de ADS.

**Escala.** Cada edição soma uns 40 trechos aos 344 de hoje; o Pinecone serverless trata milhões de vetores, então o tamanho da base não é problema. O que muda com mais edições é a busca: mais trechos parecidos competem pelos 4 lugares, e pode ser preciso filtrar por edição ou tipo (os metadados já existem) ou reordenar os resultados, além de medir o limiar de novo a cada edição (passo 5). O site (Vercel) e o banco (MongoDB Atlas) crescem com o uso. O gargalo é a cota gratuita da Groq: uns 200 mil tokens por dia por modelo e uns 2.900 tokens por resposta com RAG, o que dá umas 70 respostas por dia por modelo, por isso o limite de perguntas por visitante. No plano pago, as respostas custariam cerca de US$ 1,07 a cada mil no gpt-oss-120b: 100 estudantes fazendo 10 perguntas por dia durante um mês (30 mil respostas) custariam uns US$ 32. Outro curso do câmpus usaria a mesma base com o próprio PPC, separado por um campo de curso nos metadados e filtrado na busca.

## Avaliação

`npm run avaliar` (`scripts/avaliar.mjs`) mede o assistente nas provas de 2017 e 2021, que ficam fora da base de propósito: o modelo não viu essas questões, nem pela busca. Se uma delas aparecer num resultado do Pinecone, o script para.

```bash
npm run gerar-temas -- --conjunto teste                       # 1x: rascunho das disciplinas esperadas
npm run avaliar -- --modelo openai/gpt-oss-120b               # acurácia nas 3 configurações
npm run avaliar -- --modelo openai/gpt-oss-120b --limite 6    # só as 6 primeiras questões
npm run avaliar -- --modelo openai/gpt-oss-120b --config completa
npm run avaliar -- --modelo openai/gpt-oss-120b --recusa      # casos de recusa
npm run avaliar -- --resumo                                   # refaz o resumo sem chamar a IA
npm run avaliar -- --amostra 24                               # amostra para avaliar a fundamentação (.md e .html)
npm run avaliar -- --amostra 24 --ate "2026-12-07 13:36:11"   # a amostra que o grupo avaliou (só respostas até esse horário)
npm run avaliar -- --disciplinas-esperadas                    # lista para revisar o gabarito do direcionamento
npm run consistencia                                          # busca com perguntas reformuladas (só Pinecone)
```

O que mede:

| Métrica | Como |
|---|---|
| **Acurácia** | As 69 objetivas com gabarito (34 de 2017, 35 de 2021; as anuladas ficam de fora). O modelo resolve a questão e termina com "Resposta: X"; o script compara com o gabarito oficial. Sai por configuração, com intervalo de confiança de 95% e separada entre questões com e sem figura (18 dependem de uma figura que não está no texto). |
| **Direcionamento ao curso** | A resposta indica, numa linha "Disciplina do curso:", a disciplina que trata do assunto. Conta se ela é uma das esperadas para a questão. As esperadas vêm de `npm run gerar-temas -- --conjunto teste` (gravadas em `temas.json`, que a ingestão só lê para as questões do índice) e precisam ser revisadas pelo grupo: são um rascunho gerado por IA. |
| **Recusa** | Os casos de `tests/avaliacao/casos-recusa.json`: fora do escopo, injeção de prompt, gabarito que não está na base e dado que não está na base. Usa o prompt do chat (modo dúvida) com a base completa. Classificação automática por regras de cada caso; os textos ficam gravados para conferir. |
| **Latência e tokens** | Tempo da resposta do modelo (a busca é medida à parte) e tokens de entrada e de saída. |
| **Consistência da busca** | `npm run consistencia`: 18 dúvidas de `tests/avaliacao/casos-consistencia.json`, cada uma escrita de três jeitos (formal, informal e só palavras-chave). Mede se cada formulação traz um trecho que responde, se as três trazem o mesmo 1º trecho e quanto os trechos coincidem. Só usa o Pinecone, sem a cota da Groq; resultado em `docs/resultados/consistencia.md`. |
| **Custo estimado** | Tokens medidos × preço do plano pago da Groq (`PRECOS` em `scripts/avaliar.mjs`, com a data da consulta), no resumo. |
| **Fundamentação** | Revisão humana: `--amostra 24` tira, em ordem fixa, 4 respostas com RAG de cada modelo e configuração, com a questão e o texto dos trechos recebidos, e divide entre 4 avaliadores (`--avaliadores`), cada um com uma de cada. O grupo dá as notas com `tests/avaliacao/rubrica-fundamentacao.md`. O `.html` da amostra imprime em PDF. |

As três configurações: **sem-rag** (a questão sozinha), **provas** (trechos só das questões de 2008, 2011 e 2014) e **completa** (a base inteira, como no chat). As questões indexadas trazem as disciplinas ligadas (do tema gerado), então mesmo a configuração só com provas pode citar disciplinas do PPC.

Cada modelo é medido sozinho, sem a fila de reserva do chat, e com temperatura 0. A acurácia usa um prompt próprio (`montarPromptDeResolucao`, em `src/lib/prompt.ts`): o do chat proíbe apontar a alternativa correta sem o gabarito oficial nos trechos, e nas questões de teste ele nunca está. A recusa usa o prompt do chat.

As respostas ficam em `docs-enade/avaliacao/respostas.jsonl`, fora do git porque trazem trechos das provas. Rodar de novo continua de onde parou, e uma versão nova do prompt é medida do zero. Se a internet cai, a rodada para sem gravar a falha como resposta. O resumo sai em [`docs/resultados/resumo.md`](docs/resultados/resumo.md) e uma linha por resposta, sem o texto, em `docs/resultados/resultados.csv`: esses dois ficam no git. Cada modelo entra no resumo só com as questões que já respondeu em todas as configurações, e uma tabela compara o RAG com a questão sozinha, questão a questão (teste exato de McNemar).

**Cota:** cada modelo do plano gratuito da Groq tem uns 200 mil tokens por dia, divididos com o chat no ar, e uma rodada completa (69 questões × 3 configurações) gasta uns 450 mil (medido: uns 1.000 tokens por resposta sem RAG e 2.800 com RAG). Com a chave do chat, o script usa no máximo metade do limite por minuto e para em 100 mil tokens por dia por modelo (`--tpm` e `--orcamento-diario` mudam isso); rode de novo no dia seguinte. O dia é contado em UTC, como na Groq: vira às 21h de Brasília. Com `GROQ_API_KEY_AVALIACAO`, de outra conta da Groq, vai no ritmo máximo sem tirar cota do chat. Os modelos têm cotas separadas: dá para rodar um processo por modelo ao mesmo tempo.

## Variáveis de ambiente

Crie um `.env.local` na raiz:

```bash
MONGODB_URI=            # string de conexão do MongoDB

# IA / RAG
GROQ_API_KEY=           # chave da Groq
PINECONE_API_KEY=       # chave do Pinecone (índice e embeddings)
PINECONE_INDEX_HOST=    # host do índice, sem "https://"
MODELOS_IA=             # opcional; fila "provedor:modelo" separada por vírgula
                        # (padrão: groq:openai/gpt-oss-120b,groq:openai/gpt-oss-20b,groq:qwen/qwen3.8-27b)
NVIDIA_API_KEY=         # opcional; só se um modelo nvidia: entrar em MODELOS_IA
GEMINI_API_KEY=         # opcional; só se um modelo gemini: entrar em MODELOS_IA
GROQ_API_KEY_AVALIACAO= # opcional; chave de outra conta da Groq só para npm run avaliar (não tira cota do chat)

# Limites de uso (todos opcionais; ver "Acesso e limites")
RATE_LIMIT_PER_MINUTE=    # por visitante (padrão: 4)
RATE_LIMIT_PER_DAY=       # por visitante (padrão: 40)
RATE_LIMIT_IP_PER_MINUTE= # por rede (padrão: 20)
RATE_LIMIT_IP_PER_DAY=    # por rede (padrão: 200)
SAL_DA_REDE=              # texto aleatório misturado ao IP antes do hash (recomendado em produção)
```

O índice do Pinecone precisa ter **768 dimensões** e **métrica cosine**.

## Rodando

```bash
npm install
npm run dev             # http://localhost:3000
npm run lint
npm run build
```

**Integração contínua:** a cada PR e a cada push na `main`, o GitHub Actions (`.github/workflows/ci.yml`) roda lint, a checagem de cores, o build, a checagem de tipos e a de acessibilidade, com um MongoDB descartável. Nenhuma chave real fica no GitHub.
