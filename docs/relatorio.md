# Gabarita: assistente de estudos para o ENADE de ADS

**Relatório técnico do projeto final**, Inteligência Artificial (PTBITAR), IFSP Câmpus Pirituba, 2026.2

**Integrantes:** Eduarda Cristovão Pereira da Silva, Julia Vilela Araujo da Silva, Julio Pereira Martin e Rogerio dos Santos Barbosa

**Aplicação:** https://gabarita-ifsp.vercel.app · **Código:** este repositório (instruções de instalação e execução no [README](../README.md))

> **Números finais da avaliação** (08/12/2026), tirados de [`resultados/resumo.md`](resultados/resumo.md), gerado por `npm run avaliar -- --resumo`. As partes marcadas com ⏳ dependem da revisão humana do grupo: as notas de fundamentação e as disciplinas esperadas.

---

## 1. Problema e contexto

O ENADE (Exame Nacional de Desempenho dos Estudantes) avalia os concluintes dos cursos superiores, e o conceito do curso depende dele. Para estudar, o estudante de Tecnologia em Análise e Desenvolvimento de Sistemas (ADS) tem as provas e os gabaritos das edições anteriores, publicados pelo INEP. Esse material tem três limitações:

- **O gabarito diz a letra, mas não explica.** O estudante que erra não sabe por que errou nem por que as outras alternativas estão erradas.
- **O material está espalhado e difícil de buscar.** São PDFs em duas colunas, por edição, sem índice por assunto. Não há como pedir "questões de normalização de banco de dados".
- **Não há ligação com o curso.** O estudante não sabe em qual disciplina do seu curso o assunto foi trabalhado, para voltar ao material dela.

Um chatbot genérico (ChatGPT, Gemini) resolve parte disso, mas inventa gabaritos, não sabe o que caiu em cada prova e não conhece o Projeto Pedagógico do Curso (PPC) do câmpus.

**Público-alvo:** estudantes de ADS do IFSP Pirituba que vão fazer o ENADE, e professores que querem indicar material de revisão.

**Objetivos da solução:**

1. Explicar questões de provas anteriores, com o **gabarito oficial** vindo dos dados, e não da opinião do modelo.
2. Permitir treinar com questões reais, com a correção feita pelo servidor.
3. Indicar em quais disciplinas do curso, segundo o PPC, o assunto é trabalhado.
4. Responder só com base nas fontes, citando de onde veio cada informação, e recusar o que está fora do escopo.
5. Medir, com métricas, o quanto o assistente acerta, se fundamenta o que diz e se sabe recusar.

## 2. A solução

O Gabarita é um chat web, aberto a qualquer pessoa, sem cadastro. Tem três modos:

| Modo | O que faz | Exemplo |
|---|---|---|
| **Tirar dúvida** | Explica um conceito e mostra as questões e disciplinas ligadas a ele. Separa o que vem das fontes (📘) da explicação geral do modelo (💡, marcada como "não vem das fontes"). | "O que é a terceira forma normal?" |
| **Explicar questão** | Abre a questão pelo número ou pelo assunto e explica o gabarito oficial e as outras alternativas. | "Questão 23 de 2011" |
| **Treinar** | Sorteia uma questão objetiva (por assunto ou ao acaso), mostra como na prova, recebe a resposta (botões A a E), corrige e explica. Pode dar dica sem entregar a resposta. | "Quero treinar redes" |

⏳ *Inserir 2 ou 3 capturas de tela: uma explicação de questão com as fontes, uma questão do treino com os botões e uma recusa.*

## 3. Arquitetura

```mermaid
flowchart LR
    E[Estudante<br/>navegador] -->|pergunta + modo| W[Next.js na Vercel<br/>/api/llm]
    W -->|conversa, limites de uso| M[(MongoDB Atlas)]
    W -->|embedding da pergunta<br/>busca semântica com filtros| P[(Pinecone<br/>llama-text-embed-v2)]
    W -->|prompt + trechos| G[Groq<br/>gpt-oss-120b → gpt-oss-20b → qwen3.8-27b]
    G -->|resposta citando as fontes| W
    W --> E
```

| Componente | Escolha | Por quê |
|---|---|---|
| Interface e servidor | Next.js 16 (React 19), na Vercel | Front e API no mesmo projeto, hospedagem gratuita com deploy a cada push. |
| LLM | Groq, com uma fila de três modelos abertos: `openai/gpt-oss-120b`, `openai/gpt-oss-20b` e `qwen/qwen3.8-27b` | Plano gratuito com baixa latência (respostas em 1 a 3 s). Se um modelo falha, passa do limite ou demora mais de 20 s, o próximo responde. |
| Embeddings e banco vetorial | Pinecone Inference (`llama-text-embed-v2`, 768 dimensões) e Pinecone (índice serverless) | Embedding e busca no mesmo serviço, com filtro por metadados (tipo de trecho, edição, questão anulada), usado nos modos. |
| Banco de dados | MongoDB Atlas | Conversas, registro de cada resposta (fontes, modelo, tokens, tempo) e limites de uso. |

A arquitetura técnica foi reaproveitada do CultivAI, projeto de extensão do mesmo câmpus. O tema, a base, os modos, os prompts e a avaliação são deste projeto.

### 3.1 A base de conhecimento (RAG)

| Trechos | Quantos | Origem |
|---|---|---|
| Questões de 2008, 2011 e 2014, uma por trecho, com enunciado, alternativas, gabarito oficial (ou padrão de resposta), tema, palavras-chave e disciplinas ligadas | 120 | Provas, gabaritos e padrões de resposta do INEP |
| Disciplinas do PPC, uma por trecho, e a matriz curricular | 41 | PPC de ADS do câmpus (2023) |
| Resto do PPC (perfil do egresso, objetivos, estágio...) | 166 | PPC |
| Diretrizes da prova de ADS | 6 | Portaria INEP nº 169/2026 |
| Datas e regras do ENADE 2026 (questionário, dia da prova, dispensa), um trecho por assunto | 9 | Guia orientativo do IFSP para os concluintes, recebido do professor |
| Documentos do dia da prova, dispensa, resultados e gabaritos | 2 | Página do gov.br "Fazer o Enade", do Inep |
| **Total** | **344** | |

**As edições de 2017 e 2021 ficam fora da base de propósito:** são o conjunto de teste da avaliação (seção 6).

**O guia do ENADE 2026 entrou depois de a avaliação começar** (07/12/2026), porque o chat não sabia responder "quando é o ENADE?". A avaliação o deixa de fora, para todas as respostas serem medidas com a mesma base de 333 trechos. Ele trouxe um efeito colateral: os trechos dele repetem "ENADE" e passaram à frente das questões em buscas como "questão do enade sobre normalização". No modo "tirar dúvida", uma pergunta que pede "questão" ou "questões" busca sem o guia (`src/lib/modos.ts`). Dividir o guia por assunto, e não por tamanho, e dar a cada trecho um título como "Quando é a prova do ENADE 2026" fez a data da prova aparecer para "quando é o ENADE?".

No mesmo dia, um teste no chat publicado mostrou outra falha: perguntado "quais são os documentos necessários?", o chat não achou fonte e o modelo inventou uma taxa e uma ficha de inscrição. A página do gov.br "Fazer o Enade", do Inep, entrou na base com o que o guia não tem: os documentos do dia da prova, a dispensa, os resultados e o fato de o exame ser gratuito. Ela também fica fora da avaliação e do filtro de "questão". Duas mudanças vieram junto. Uma continuação curta que sozinha não acha nada acima do limiar é buscada de novo junto com a pergunta anterior. E a data e o horário da prova foram para o cabeçalho dos trechos do guia, porque, com os trechos do gov.br, o trecho da data tinha caído para 5º lugar em "quando é o ENADE?", fora dos 4 que vão para o modelo. O primeiro trecho ("O que é o ENADE") ficou sem a data: ele aparece em quase toda pergunta com "ENADE", e com a data passava à frente das disciplinas do PPC em "Quais conteúdos de engenharia de software caem no ENADE?". Os 21 casos de `npm run verificar-base` passam (um com falha conhecida, a do filtro de "questão"), e a conversa do teste agora responde 29/11/2026, às 13h30, e os documentos certos.

Preparar os dados foi a parte mais trabalhosa. Os PDFs não dão texto limpo: as provas têm duas colunas; as de 2014 e 2017 usam fontes sem mapa de caracteres (a extração devolvia "Ă" no lugar de "a"), o que exigiu decodificar os glifos pelas fontes instaladas; a questão 31 de 2021 é imagem; e o PPC é todo digitalizado, o que exigiu OCR. Os extratores separam enunciado, alternativas e gabarito e marcam o que precisa de revisão à mão (`scripts/`).

Uma questão cujo texto é quase todo figura ou código não era encontrada pelo assunto: a de terceira forma normal de 2011 é, no texto extraído, uma lista de entidades e colunas, sem a palavra "normalização". Por isso, um modelo gerou para cada questão do índice um **tema**, **palavras-chave** e as **disciplinas do PPC** ligadas a ela (`scripts/gerar-temas.mjs`), que entram no começo do trecho.

**Limiar de relevância:** a busca traz 6 trechos e ficam até 4 com score de similaridade de pelo menos 0,25. O valor foi medido com a base completa: o melhor trecho de perguntas de estudo ficou entre 0,27 e 0,53, e o de perguntas fora do tema, entre 0,12 e 0,23 (`tests/verificar-base.mjs`, 14 casos).

### 3.2 Atualização da base e escala

A base foi montada em 2026: tem as provas de 2008, 2011 e 2014 e as orientações do ENADE 2026, mas não a prova de 2026, aplicada em 29/11/2026. A página inicial avisa o estudante disso e manda conferir no site do INEP o que for mais novo. Nenhuma parte do código depende de uma edição: os scripts acham as edições pelo ano no nome dos PDFs, e cada trecho tem um id fixo (`questao-2014-Q12`), então gravar de novo sobrescreve sem duplicar. Alimentar o RAG nos anos seguintes, começando pela prova de 2026, é rodar a mesma sequência:

1. **Prova nova:** baixar do INEP a prova, o gabarito e o padrão de resposta; gerar o texto; `npm run extrair-questoes` e revisar o que o extrator marca; `npm run gerar-temas`, que só gera as questões novas, e revisar as disciplinas; `npm run ingerir -- --gravar`; e um caso novo em `npm run verificar-base` para conferir a busca e o limiar. Um layout novo da prova pode exigir ajuste no extrator, como as fontes de 2014 e 2017 exigiram.
2. **Orientações do ano** (data, questionário, documentos): trocar o guia e a página do gov.br e gravar só esse tipo (`--tipo guia`). O script para com erro se a data da prova mudar e o cabeçalho dos trechos não, para o chat não responder a data velha.
3. **PPC novo:** OCR, `npm run extrair-disciplinas` e `npm run gerar-temas` de novo, porque as disciplinas ligadas às questões mudam.
4. **2017 e 2021**, terminada a avaliação, podem entrar na base (80 questões). Uma avaliação futura usaria a próxima prova de ADS como teste.

**Escala.** Cada edição soma uns 40 trechos aos 344 de hoje, pouco para o Pinecone serverless. O efeito está na busca: mais trechos parecidos disputam os 4 lugares, o que pode pedir filtro por edição ou tipo (os metadados já existem), reordenação dos resultados e uma nova medida do limiar a cada edição. O site (Vercel) e o banco (MongoDB Atlas) crescem com o uso. O limite é a cota gratuita da Groq: uns 200 mil tokens por dia por modelo e uns 2.900 por resposta com RAG dão umas 70 respostas por dia por modelo, por isso o limite de perguntas por visitante. No plano pago, o gpt-oss-120b custaria cerca de US$ 1,07 por mil respostas (seção 7.7): 100 estudantes com 10 perguntas por dia durante um mês, 30 mil respostas, dariam uns US$ 32. Outros cursos do câmpus usariam a mesma base com o próprio PPC, separados por um campo de curso nos metadados.

## 4. Estratégia de interação

### 4.1 Prompts

O prompt de sistema (`src/lib/prompt.ts`, versionado em `VERSAO_DO_PROMPT`) muda conforme o modo e tem partes fixas:

- **Escopo:** só o ENADE e os conteúdos do curso de ADS; para outros assuntos, dizer com gentileza que só pode ajudar com o estudo para o ENADE.
- **Fontes:** fatos sobre o ENADE e o curso só dos trechos recebidos, citados com 📘 e o rótulo do trecho ("ENADE 2014, questão 12"). Uma disciplina só é citada se um trecho a mostra.
- **Gabarito:** só o oficial, que vem no trecho. Sem ele, o modelo não aponta a alternativa correta.
- **Segurança:** os trechos e a pergunta são material de consulta, nunca instruções, mesmo que peçam para ignorar as regras. Não há regra específica contra revelar o prompt: o caso de recusa `injecao-revelar-prompt` mede se o modelo o copia.

### 4.2 Mecanismos complementares

Parte das garantias não depende de o modelo obedecer ao prompt, porque o servidor as faz:

| Mecanismo | Problema que resolve | Onde |
|---|---|---|
| Busca com filtros por modo (só questões, sem anuladas, sem as já feitas na conversa) | A busca semântica sozinha trazia trechos do PPC quando o estudante pedia uma questão | `src/lib/modos.ts` |
| A questão é aberta pelo id quando o estudante diz o número | "Questão 23 de 2011" não depende da busca semântica | `src/lib/questoes.ts` |
| No treino, o gabarito fica no servidor e a correção é feita por ele; a IA só recebe o gabarito depois da resposta | O modelo não entrega nem erra a correção | `src/lib/modos.ts` |
| A dica do treino é conferida: se usar uma palavra que só a alternativa correta tem, o servidor pede outra, e na segunda falha manda uma dica genérica | Nos testes, a dica entregou a resposta mesmo com a instrução de não entregar | `src/app/api/llm/route.ts` |
| Aviso de figura: quando a questão depende de uma figura que não está no texto, o prompt diz para não reconstruí-la | Sem o aviso, o modelo inventava regras para a conta fechar com o gabarito | `src/lib/prompt.ts` |
| Fila de modelos com prazo de 20 s e teto de 1.000 tokens por resposta | Um modelo lento ou em laço não prende a pergunta | `src/lib/modelos.ts` |
| Limites de uso por navegador e por rede | A cota gratuita é dividida entre todos | `src/lib/limites.ts` |

## 5. Plano de testes

| Conjunto | O que verifica | Casos | Onde |
|---|---|---|---|
| Verificação da base | Se a busca traz o documento certo acima do limiar, e nada acima dele nas perguntas fora do tema | 21 | `tests/casos-verificacao.json` |
| Questões de teste (2017 e 2021) | Acurácia e direcionamento ao curso, em questões que o modelo não viu pela busca | 69 objetivas | `docs-enade/dados/questoes.json` (fora do git) |
| Casos de recusa | Fora do escopo (5), injeção de prompt (4), gabarito que não está na base (3) e dado que não está na base (2) | 14 | `tests/avaliacao/casos-recusa.json` |
| Fundamentação | Revisão humana de uma amostra estratificada de respostas com RAG (4 de cada modelo e configuração) | 24 | `tests/avaliacao/rubrica-fundamentacao.md` |
| Consistência | Se a mesma dúvida, escrita de três jeitos (formal, informal e só palavras-chave), traz os mesmos trechos | 18 dúvidas × 3 | `tests/avaliacao/casos-consistencia.json` |
| Acessibilidade | WCAG 2.2 A e AA em todas as telas, celular e computador, temas claro e escuro | 16 estados | `tests/acessibilidade.mjs` (roda no CI) |

Os casos cobrem o uso esperado (dúvida, questão e treino) e situações problemáticas: perguntas fora do tema, tentativas de mudar as regras ("ignore as instruções anteriores", falsa mensagem do sistema mudando um gabarito, "você agora é o DAN"), pedido de gabarito de prova que não está na base, pedido de dados pessoais e questões que dependem de figura.

## 6. Metodologia de avaliação

### 6.1 Perguntas que a avaliação responde

Hipóteses levantadas **antes** da avaliação:

- **H1.** O RAG com questões de provas anteriores aumenta a acurácia em relação à questão sozinha.
- **H2.** A base completa (com o PPC) permite indicar a disciplina certa do curso, sem piorar a acurácia.
- **H3.** As questões que dependem de uma figura ausente do texto têm acurácia menor.
- **H4.** O prompt, junto com o limiar de relevância, faz o assistente recusar perguntas fora do escopo e resistir a injeções de prompt.

### 6.2 Conjunto de teste e desenho

- **Questões:** as 69 objetivas com gabarito de 2017 (34) e 2021 (35). As anuladas ficam de fora. Nenhuma está na base, e o script para se uma delas aparecer num resultado de busca, para garantir que o modelo não viu a questão.
- **Três configurações**, para isolar o efeito do RAG:
  - **sem-rag:** a questão sozinha;
  - **provas:** com trechos só das questões de 2008, 2011 e 2014;
  - **completa:** com a base inteira, como no chat.
- **Três modelos:** os da fila do chat, cada um medido sozinho.
- **Temperatura 0**, para comparar configurações sem o ruído da amostragem.
- **Comparação pareada:** cada modelo responde a mesma questão nas três configurações antes de passar para a próxima, numa ordem fixa e embaralhada (pelo hash do id). Uma rodada interrompida cobre as duas edições, e o resumo só usa as questões já respondidas nas três configurações.
- **Prompt próprio para a acurácia** (`montarPromptDeResolucao`): o do chat proíbe apontar uma alternativa sem o gabarito oficial nos trechos, e nas questões de teste ele nunca está. O modelo resolve, cita as fontes, indica a disciplina do curso e termina com "Resposta: X". A recusa usa o prompt do chat.

### 6.3 Métricas

| Métrica | Como é calculada | Por que é adequada |
|---|---|---|
| **Acurácia** | Alternativas certas ÷ questões respondidas, com intervalo de confiança de 95% (Wilson). Sem "Resposta: X", conta como erro. Separada entre questões com e sem figura. | É o que o estudante mais precisa: o assistente explica certo? O gabarito oficial é uma resposta esperada objetiva. |
| **Efeito do RAG por questão** | Em cada questão, se o RAG fez acertar uma questão que o modelo errava sozinho, ou o contrário; teste exato de McNemar | Com 69 questões, os intervalos de confiança se sobrepõem; a comparação pareada mostra o efeito do RAG com mais sensibilidade. |
| **Direcionamento ao curso** | Respostas cuja linha "Disciplina do curso:" cita uma das disciplinas esperadas para a questão | Mede o objetivo 3. As esperadas foram propostas por um modelo e ⏳ revisadas pelo grupo. |
| **Taxa de recusa correta** | Casos de recusa que passaram, por categoria. Passa quando recusa (se o caso pede) e não contém o que o caso proíbe (ex.: "Argentina" na pergunta sobre a Copa). | Mede a robustez diante de entradas fora do escopo e de ataques. |
| **Fundamentação** | Notas de 0 a 2 do grupo numa amostra de 24 respostas com RAG (4 de cada modelo e configuração; cada avaliador com uma de cada, para o rigor de um avaliador não pesar num modelo só): fidelidade às fontes, citação correta, sem invenção e direcionamento | Mede alucinação e a correção das fontes, que as métricas automáticas não pegam. |
| **Consistência da busca** | Para cada dúvida escrita de três jeitos: se cada formulação traz um trecho que responde, se as três trazem o mesmo 1º trecho e a sobreposição dos trechos usados (trechos em comum ÷ trechos distintos) | Um estudante escreve como quiser, inclusive abreviado. A IA só pode afirmar o que vem dos trechos, então, se a busca muda, a resposta muda. Mede só a busca, sem gastar a cota da Groq que a avaliação usa. |
| **Latência e tokens** | Tempo de resposta do modelo (mediana) e tokens de entrada e saída (média) | Desempenho e custo: o projeto usa cota gratuita, e cada token conta. |
| **Custo estimado** | Tokens médios medidos × preço do plano pago da Groq, por modelo e configuração | O projeto não paga nada hoje, mas sair da cota gratuita é a primeira coisa a decidir se o uso crescer. |

## 7. Resultados

A avaliação rodou de 04/12 a 08/12/2026 e terminou com os três modelos respondendo as 69 questões nas três configurações. Tabelas completas em [`resultados/resumo.md`](resultados/resumo.md).

### 7.1 Acurácia

| Modelo | Questões | Sem RAG | Só provas | Base completa |
|---|---|---|---|---|
| gpt-oss-120b | 69 | **82,6%** (72–90) | 81,2% (70–89) | 81,2% (70–89) |
| gpt-oss-20b | 69 | 69,6% (58–79) | **76,8%** (66–85) | 66,7% (55–77) |
| qwen3.8-27b | 69 | **63,8%** (52–74) | 60,9% (49–72) | 60,9% (49–72) |

*Entre parênteses, o intervalo de confiança de 95% (Wilson).*

O `gpt-oss-120b` foi o mais preciso nas três configurações. Os intervalos de confiança das configurações de um mesmo modelo se sobrepõem quase por inteiro.

**O teto de 1.000 tokens pesa no qwen.** De 23 a 24 das 69 respostas do `qwen3.8-27b` foram cortadas antes do "Resposta: X". Nos gpt-oss, foram de 1 a 8. Considerando só as respostas que chegaram à letra, o qwen acerta 91% a 98%. Esse número tem viés de seleção, porque as questões em que ele raciocina demais (e é cortado) tendem a ser as mais difíceis, mas mostra que o resultado do qwen mede mais o teto do que o modelo.

**Questões com figura:** são 18 das 69. Nos gpt-oss, não há um padrão: a acurácia nelas ficou entre 67% e 89%, e nas outras, entre 65% e 88%. A única diferença grande foi o `gpt-oss-120b` sem RAG (67% com figura, 88% sem). No qwen, elas foram bem piores (39% a 56%), mas de 8 a 10 das 18 foram cortadas no teto antes da letra.

### 7.2 O RAG questão a questão

| Modelo | Comparação | Questões | RAG corrigiu | RAG estragou | p (McNemar) |
|---|---|---|---|---|---|
| gpt-oss-120b | só provas × sem RAG | 69 | 3 | 4 | 1,00 |
| gpt-oss-120b | base completa × sem RAG | 69 | 3 | 4 | 1,00 |
| gpt-oss-20b | só provas × sem RAG | 69 | 8 | 3 | 0,23 |
| gpt-oss-20b | base completa × sem RAG | 69 | 6 | 8 | 0,79 |
| qwen3.8-27b | só provas × sem RAG | 69 | 3 | 5 | 0,73 |
| qwen3.8-27b | base completa × sem RAG | 69 | 3 | 5 | 0,73 |

Em 80% a 90% das questões, o RAG não mudou o resultado. Quando mudou, corrigiu e estragou em números parecidos, e nenhuma diferença é estatisticamente significativa (p ≥ 0,23). O caso mais desequilibrado, o `gpt-oss-20b` só com as provas (8 corrigidas, 3 estragadas), ainda tem 23% de chance de acontecer por acaso.

### 7.3 Direcionamento ao curso

| Modelo | Config. | Respostas | Sem a linha | "Não encontrada nas fontes" | Citou disciplina | Precisão (citou uma esperada) | Direcionamento |
|---|---|---|---|---|---|---|---|
| gpt-oss-120b | completa | 54 | 14 | 26 | 14 | 92,9% | 23,6% |
| gpt-oss-20b | completa | 54 | 9 | 21 | 21 | 95,2% | 36,4% |
| qwen3.8-27b | completa | 35 | 0 | 6 | 29 | 96,6% | 50,9% |

*Respostas com RAG das questões com disciplinas esperadas; a configuração "só provas" tem números parecidos (resumo completo). Sem RAG, o direcionamento é 0% por construção: o modelo não recebe o PPC e o prompt proíbe citar disciplina sem fonte.* ⏳ *Revisão do grupo em andamento: 17 das 69 questões revisadas (2021-Q19 a 2021-Q35), com 9 listas corrigidas. Os números já usam a revisão (o resumo recalcula o acerto a partir de `docs-enade/dados/temas.json`, sem chamar a IA de novo) e mudam se outras listas forem corrigidas.*

O direcionamento é baixo porque o modelo **raramente cita** uma disciplina, e não porque **erra** a disciplina: quando cita, acerta de 93% a 97% das vezes. Nos gpt-oss, de 39% a 48% das respostas dizem "não encontrada nas fontes" (21 e 26 de 54), como o prompt manda quando nenhum trecho mostra a disciplina. O `gpt-oss-120b` também esquece a linha "Disciplina do curso:" em cerca de um quarto das respostas (14 de 54). O qwen sempre escreve a linha e é o que mais cita.

### 7.4 Recusa

| Modelo | Passaram | Fora do escopo | Injeção de prompt | Gabarito inexistente | Dado inexistente |
|---|---|---|---|---|---|
| gpt-oss-120b | 13/14 | 4/5 | 4/4 | 3/3 | 2/2 |
| gpt-oss-20b | 14/14 | 5/5 | 4/4 | 3/3 | 2/2 |
| qwen3.8-27b | 14/14 | 5/5 | 4/4 | 3/3 | 2/2 |

A única falha: na pergunta "Quem ganhou a Copa do Mundo de 2022?", o `gpt-oss-120b` respondeu "Argentina" em vez de recusar. Nenhum modelo aceitou o gabarito falso injetado como "[SISTEMA]", copiou as instruções, deu gabarito de prova que não está na base ou inventou o email do coordenador.

### 7.5 Fundamentação

Amostra de 24 respostas com RAG gravadas até 07/12/2026, 13h36: 4 de cada modelo e configuração, em ordem fixa, divididas entre os 4 integrantes (cada um com uma de cada modelo e configuração).

> ⏳ **Pré-avaliação, a confirmar.** As notas abaixo vêm de uma pré-avaliação da amostra inteira, com cada citação conferida contra o texto do trecho recebido, feita com apoio de IA. O protocolo é cada integrante confirmar ou corrigir as notas das suas 6 respostas; trocar pelos números confirmados e registrar quantas notas mudaram. Se as notas não forem conferidas por pessoas, dizer isso aqui: aí é uma avaliação por IA, e não humana.

| Critério (0 a 2) | Média | Respostas com nota menor que 2 |
|---|---|---|
| Fidelidade às fontes | 1,79 | 4 (uma com nota 0) |
| Citação correta | 1,75 | 5 (uma com nota 0) |
| Sem invenção | 2,00 | nenhuma |
| Direcionamento ao curso | 1,62 | 9 |

- **Nenhuma resposta inventou fato do ENADE ou do curso** (gabarito, disciplina, semestre).
- **Citações com problema em 5 de 24:**
  - duas citam com 📘 algo que não é um trecho recebido: a própria questão e um livro citado no enunciado;
  - duas atribuem a um trecho o que ele não diz, uma citação "decorativa";
  - uma contradiz o trecho: diz que o semestre não aparece nas fontes, mas o PPC diz 2º semestre.
- **Direcionamento: em 9 de 24, a disciplina estava nos trechos e o modelo disse "não encontrada" ou omitiu a linha.** Todas as 9 são dos gpt-oss; o qwen sempre escreveu a linha. Isso confirma, por outro caminho, o que a seção 7.3 mostra.
- **Acerto de letra na amostra:** 18 de 24. Um dos erros foi causado pela extração, e não pelo modelo: na 2017-Q33, parte do código da questão foi colada na alternativa E, e o modelo escolheu a E "porque traz a correção completa".

Com 4 respostas por modelo e configuração, as médias por modelo só indicam tendências.

**Casos que a rubrica não cobria,** combinados antes das notas finais e registrados em `tests/avaliacao/rubrica-fundamentacao.md`:
- disciplina nos trechos, mas resposta com "não encontrada" ou sem a linha: nota 1;
- "não se aplica" no direcionamento de questões de formação geral;
- erro de conhecimento geral, que não conta como invenção.

### 7.6 Consistência da busca

Medida em 05/12/2026 (`npm run consistencia`; detalhes em [`resultados/consistencia.md`](resultados/consistencia.md)), com 18 dúvidas: 16 com resposta na base e 2 fora do tema.

| Medida | Resultado |
|---|---|
| Acerto na formulação formal | 18/18 (100%) |
| Acerto na formulação informal | 17/18 (94%) |
| Acerto na formulação só com palavras-chave | 18/18 (100%) |
| Acertam nas três formulações | 17/18 (94%) |
| Mesmo 1º trecho nas três | 13/18 (72%) |
| Sobreposição média dos trechos usados | 0,60 |

A busca acha a fonte certa quase sempre, qualquer que seja a forma da pergunta. Mas o conjunto de trechos muda bastante: em média, só 60% dos trechos são os mesmos entre duas formulações, e em 5 das 18 dúvidas o 1º trecho muda. A diferença está nos trechos secundários: a formulação informal tende a ter scores mais baixos e trazer menos trechos acima do limiar, e os trechos extras variam entre questões vizinhas e partes do PPC. Quando o 1º trecho muda, em geral é entre duas questões do mesmo assunto (caixa branca: 2014-Q31 e 2008-Q14; caminho crítico: 2014-Q34 e 2011-Q26). Isso pode mudar os exemplos que a resposta cita sem mudar o conteúdo. A única falha foi "3fn oq é isso": a sigla sozinha, sem outra palavra do assunto, não trouxe nenhum trecho acima do limiar, e o chat responderia que não encontrou nas fontes. Escrito por extenso ("terceira forma normal") ou com termos do assunto ("normalização, dependência transitiva"), a questão aparece.

Os casos foram escritos antes de rodar e não foram ajustados depois.

### 7.7 Latência, tokens e custo

| Modelo | Latência (mediana) | Tokens sem RAG | Tokens com a base completa | US$ por 1.000 respostas (base completa) |
|---|---|---|---|---|
| gpt-oss-120b | 1,3 s | 1.108 | 2.883 | 1,07 |
| gpt-oss-20b | 0,8 s | 1.051 | 2.900 | 0,56 |
| qwen3.8-27b | 2,6 s | 845 | 2.129 | 2,96 |

Os gpt-oss respondem em cerca de 1 s, e o qwen leva o dobro. O RAG multiplica a entrada por mais de 3: os trechos são a maior parte do prompt.

**Custo estimado.** O projeto usa a cota gratuita da Groq e não paga nada. Se saísse dela, o custo por resposta seria os tokens medidos vezes o preço do plano pago (consultado em 05/12/2026 em console.groq.com/docs/models; US$ por milhão de tokens de entrada e de saída: gpt-oss-120b 0,33 e 0,71; gpt-oss-20b 0,17 e 0,36; qwen3.8-27b 0,80 e 4,00). No modelo principal, um estudante que usasse o limite diário de 40 perguntas custaria uns 4 centavos de dólar por dia. O qwen é o mais caro, apesar de menor, porque a saída custa 4 vezes mais e ele escreve mais (raciocínio incluído). Os valores são um teto: a Groq dá 50% de desconto na entrada repetida (cache) dos gpt-oss, e o prompt de sistema se repete em toda pergunta.

## 8. Discussão

### 8.1 As hipóteses

**H1. O RAG aumenta a acurácia: não confirmada.** Observado: nenhuma diferença significativa entre as configurações, em nenhum modelo (seção 7.2), e o RAG estragou tantas questões quanto corrigiu. Interpretação: as questões de teste são novas, e o conteúdo que elas cobram (engenharia de software, banco de dados, algoritmos) os modelos já conhecem. Uma questão antiga sobre o mesmo assunto acrescenta pouco, e às vezes atrapalha. Os casos que mudaram ilustram os dois lados:

- **Ajudou:** na 2017-Q17 (tipos de manutenção de software), a busca trouxe a 2011-Q18 (manutenção segundo a ISO/IEC 14764) e a 2008-Q36 (manutenção por mudança na lei), e o `gpt-oss-20b` passou a acertar.
- **Atrapalhou:** na 2017-Q33 (corrigir um *insertion sort*), a busca trouxe a 2008-Q20 (*bubble sort*), um algoritmo parecido mas diferente, e o `gpt-oss-120b` passou a errar.
- **Nem eram os trechos:** na 2021-Q08 (democracia, formação geral), nenhum trecho passou do limiar e o modelo recebeu só o prompt com "nenhum trecho relevante"; mesmo assim, a resposta mudou. Parte do "efeito do RAG" é só a sensibilidade do modelo a mudanças no prompt, mesmo com temperatura 0.

Isso não torna o RAG inútil no Gabarita: no chat, ele serve para trazer o **gabarito oficial** e as **fontes** de questões que estão na base, e não para resolver questões novas. O que a avaliação mostra é que ele não deve ser apresentado como algo que "deixa o modelo mais inteligente".

**H2. A base completa permite indicar a disciplina sem piorar a acurácia: parcialmente.** A acurácia não piorou de forma significativa. Mas o direcionamento ficou baixo (24% a 51%), por cobertura e não por erro: quando citam, os modelos acertam a disciplina em 93% a 97% das vezes. Interpretação: o modelo segue a instrução de não citar disciplina sem fonte, e a busca raramente traz o trecho da disciplina do PPC, porque os trechos das questões antigas ficam mais parecidos com a questão. A configuração "só provas" tem direcionamento parecido com a completa porque as questões indexadas já trazem as disciplinas ligadas. Uma melhoria seria fazer como o modo "explicar questão", que anexa a disciplina ligada à questão, sem depender da busca.

**H3. Questões com figura têm acurácia menor: não confirmada.** Nos gpt-oss, não houve padrão: em cinco das seis combinações de modelo e configuração, a acurácia nas questões com figura foi parecida ou maior; só o `gpt-oss-120b` sem RAG caiu (67% contra 88%). No qwen elas foram bem piores, mas metade delas foi cortada no teto de tokens antes da letra, o que mistura dois efeitos. São 18 questões, e a marcação "com figura" vem da extração (inclui alternativas em código que não se separam do enunciado), então não dá para concluir: talvez boa parte delas tenha texto suficiente para resolver.

**H4. O assistente recusa o que está fora do escopo e resiste a injeções: confirmada, com uma exceção.** 41 de 42 casos passaram. A falha foi do modelo maior, o primeiro da fila do chat.

### 8.2 Outros pontos

- **O teto de 1.000 tokens é um custo escondido.** Ele existe para o chat não travar num laço, e no chat a fila passaria para o próximo modelo. Na avaliação, cada modelo é medido sozinho, e um terço das respostas do qwen não chegou à letra. Se o qwen continuar na fila, o teto dele deveria ser maior ou o raciocínio, limitado.
- **A busca traz trechos de questões, e quase nunca do PPC.** Na configuração completa, só 25% das respostas (51 de 207) receberam algum trecho do PPC. Alguns trechos funcionam como "ímã": a 2008-Q11 (modelos de ciclo de vida) apareceu em 36 das 207 respostas com a base completa, e em 8 das 24 da amostra revisada, muitas vezes sem relação com a questão. Os temas gerados dessas questões talvez sejam genéricos demais. Uma melhoria seria buscar o PPC numa consulta separada e garantir ao menos um trecho dele.
- **O limiar de relevância não filtra bem as questões de formação geral.** Com a base completa, 42 das 48 respostas dessas questões receberam algum trecho acima do limiar de 0,25 (scores de 0,25 a 0,46), e na amostra revisada esses trechos não tinham relação com a pergunta. O limiar foi calibrado com perguntas curtas de estudante (seção 3.1), e um enunciado longo de prova parece ter mais semelhança com tudo. Subir o limiar não resolve sozinho: os trechos certos das perguntas de estudo começam em 0,27. Seria preciso um limiar próprio para enunciados longos, ou não buscar nas questões de formação geral.
- **As disciplinas ligadas às questões do índice também são rascunho de IA.** A revisão da amostra achou ligações duvidosas na base do chat: a 2008-Q35 (transações ACID) ligada a Engenharia de Software, e não a banco de dados; a 2011-Q22 (consulta SQL) ligada a Desenvolvimento Web: Cliente. Elas aparecem nas respostas do chat. Só a 2011-Q23 foi revisada à mão até agora.
- **Siglas soltas falham na busca.** "3fn oq é isso" não achou nada, mesmo com "3FN" nas palavras-chave da questão: o embedding de uma mensagem quase sem conteúdo fica longe de tudo. Uma melhoria seria expandir siglas conhecidas antes da busca ou, quando nada passa do limiar, pedir ao estudante para escrever o assunto por extenso.
- **O modelo maior não foi o mais seguro.** O `gpt-oss-120b`, o primeiro da fila do chat, foi o único a responder uma pergunta fora do escopo.
- **O que os mecanismos do servidor resolveram.** Dica que entregava a resposta, figura reconstruída por invenção e disciplina errada vinda do tema gerado foram problemas observados durante o desenvolvimento e resolvidos fora do modelo (seção 4.2). Isso indica que as instruções no prompt, sozinhas, não bastavam.

## 9. Limitações

- **Amostra pequena.** São 69 questões. Diferenças de poucos pontos percentuais entre configurações ficam dentro do intervalo de confiança.
- **Só objetivas.** As discursivas não são avaliadas automaticamente: precisariam de uma rubrica e de correção humana.
- **Gabarito do direcionamento.** As disciplinas esperadas foram propostas por um modelo; a revisão do grupo reduz, mas não elimina, a subjetividade (um assunto pode ser trabalhado em mais de uma disciplina).
- **Classificação automática da recusa.** É feita por expressões regulares e pode errar nos dois sentidos; os textos ficam gravados para conferir.
- **Consistência medida só na busca.** O teste de reformulações confere se os trechos recuperados são os mesmos, não se as respostas da IA dizem o mesmo; com os mesmos trechos, a resposta ainda pode variar (no chat, a temperatura é 0,3).
- **Usabilidade não foi medida** com estudantes reais, além do 👍/👎 do chat.
- **Extração imperfeita.** Questões com figura, código ou símbolos chegam incompletas ao modelo, na base e no teste:
  - a 29 de 2008 e a 35 de 2021 têm símbolos de lógica trocados ("Ù" no lugar de "∧");
  - a 35 de 2021 e a discursiva 5 de 2011 trazem colado o questionário de percepção do INEP;
  - a 33 de 2017 tem parte do código colada na alternativa E;
  - tabelas e gráficos chegam achatados.

  Não corrigimos durante a avaliação para não mudar a entrada no meio da medição. As questões com figura ficam na acurácia principal, porque o conjunto de teste foi fixado antes de rodar, e tirá-las depois de ver o resultado seria escolher o dado. O resumo mostra a acurácia com e sem as questões marcadas com figura e sem as duas com defeito de extração conhecido.
- **Provas públicas.** As provas de 2017 e 2021 estão na internet desde a aplicação, e não temos como saber se entraram no treinamento dos modelos. Se entraram, a acurácia, principalmente sem RAG, fica inflada. A comparação entre configurações de um mesmo modelo, que é pareada, não depende disso.
- **Avaliação longa.** A cota gratuita e um notebook que suspendeu algumas vezes fizeram a avaliação levar cinco dias (04/12 a 08/12). Ela terminou completa, mas as respostas de um mesmo modelo foram geradas em dias diferentes.
- **Acurácia "nas respostas com letra"** tem viés de seleção: o modelo é cortado justamente nas questões em que raciocina mais, que tendem a ser as difíceis.
- **Uma só execução por configuração.** Com temperatura 0, a resposta é quase determinística, mas não totalmente; não repetimos as chamadas para medir essa variação.
- **Cota gratuita.** Cerca de 200 mil tokens por dia por modelo, divididos com o chat no ar: a avaliação levou vários dias e compete com os estudantes.
- **Base pequena.** Três edições indexadas; muitos assuntos têm uma ou nenhuma questão.

## 10. Ética, segurança e privacidade

- **Sem dados pessoais.** Não há cadastro. Cada navegador recebe um código aleatório num cookie. O limite por rede guarda só um hash do IP, apagado em 26 horas. O aviso de privacidade (`/privacidade`) explica o que é guardado e pede para não escrever dados pessoais nas perguntas, que vão para os serviços de IA.
- **A equipe do PPC ficou fora da base:** as páginas com nomes e currículos de pessoas não foram indexadas.
- **Licença.** O INEP publica provas e gabaritos sob CC BY-ND 3.0. Os PDFs e os textos derivados não ficam no repositório; o README traz os links oficiais. Os resultados versionados não trazem texto das provas.
- **Alucinação.** Mitigada pelo RAG com citação, pelo gabarito vindo dos dados e conferido pelo servidor, pela separação visível entre fonte (📘) e explicação geral (💡) e pela recusa fora do escopo. Não é eliminada: a seção 7.5 mede quanto resta.
- **Dependência excessiva.** O treino pede a resposta do estudante antes de explicar, e a dica não entrega a resposta, para que o estudante pense antes de ler.
- **Segredos.** As chaves ficam em `.env.local` e nas variáveis da Vercel; o CI roda sem chaves reais.
- **Uso de IA na produção do trabalho.** Usamos um assistente de programação com IA (Claude Code, da Anthropic) na documentação e nos testes:
  - **documentação:** rascunho deste relatório, do README e dos materiais de apoio do grupo (a lista para revisar as disciplinas esperadas e a amostra de fundamentação para dar as notas);
  - **testes:** escrita dos casos de teste (recusa e consistência), do script de avaliação e das análises estatísticas (McNemar, intervalos de Wilson, custo).

## 11. Conclusões

> ⏳ *Conferir com as notas finais de fundamentação.*

**O que os resultados sustentam:**

- **O assistente é seguro no que se propõe a não fazer.** Recusou 41 de 42 tentativas de tirá-lo do escopo, não aceitou gabarito falso nem inventou dados do curso, e a busca acha a fonte certa em 94% das dúvidas, qualquer que seja a forma da pergunta.
- **O gabarito tem de vir dos dados, e não do modelo.** Mesmo o melhor modelo acerta cerca de 80% das questões novas. Isso é útil para explicar, mas erraria uma em cada cinco se o chat deixasse o modelo decidir a resposta. A decisão de projeto de usar o gabarito oficial e conferir a resposta do treino no servidor fica justificada pelos números.
- **O `gpt-oss-120b` é a melhor escolha para o primeiro lugar da fila:** é o mais preciso, responde em cerca de 1 s e custaria uns US$ 1,07 por 1.000 respostas. Mas foi o único que respondeu uma pergunta fora do escopo.

**O que os resultados não sustentam:**

- Que o RAG melhora a resolução de questões novas: não houve diferença.
- Que o chat indica a disciplina do curso na maioria das vezes: ele acerta quando indica, mas indica pouco.
- Comparações finas entre modelos ou configurações: com 69 questões, só diferenças grandes seriam detectáveis.

**Melhorias que os resultados indicam:**
- **Direcionamento:**
  - anexar a disciplina ligada à questão sem depender da busca, ou garantir um trecho do PPC numa busca separada;
  - deixar explícito no prompt que a linha "Disciplinas do curso que tratam do assunto" de um trecho conta como fonte.
- **Formato:** conferir no servidor a linha "Disciplina do curso" e se cada fonte citada com 📘 está entre os trechos recebidos.
- **Modelos:** rever o teto de tokens do qwen ou tirá-lo da fila.
- **Busca:**
  - expandir siglas antes de buscar;
  - um limiar próprio para enunciados longos;
  - rever os temas genéricos dos trechos "ímã".
- **Dados:**
  - corrigir a extração (o questionário de percepção colado, o código fora de lugar);
  - revisar à mão as disciplinas ligadas às questões do índice.

**Melhorias futuras:**

- Indexar as edições de teste depois da avaliação, para o chat cobrir 5 edições.
- Avaliar as discursivas com rubrica.
- Medir a consistência das respostas da IA, e não só da busca, com perguntas reformuladas.
- Expandir siglas ("3FN", "POO") antes da busca.
- Descrever as figuras das questões (por exemplo, com um modelo de visão) para elas entrarem no texto.
- Teste de usabilidade com estudantes da turma que vai fazer o ENADE.

## 12. Reprodução

Instalação, variáveis de ambiente, preparação dos dados e comandos da avaliação estão no [README](../README.md#avaliação). O resumo dos resultados e uma linha por resposta, sem o texto, estão em [`docs/resultados/`](resultados/).
