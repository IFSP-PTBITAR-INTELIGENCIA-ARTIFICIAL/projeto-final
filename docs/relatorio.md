# Gabarita: assistente de estudos para o ENADE de ADS

**Relatório técnico do projeto final**, Inteligência Artificial (PTBITAR), IFSP Câmpus Pirituba, 2026.2

**Integrantes:** Eduarda Cristovão Pereira da Silva, Julia Vilela Araujo da Silva, Julio Pereira Martin e Rogerio dos Santos Barbosa

**Aplicação:** https://gabarita-ifsp.vercel.app · **Código:** este repositório (instruções de instalação e execução no [README](../README.md))

> **Rascunho.** As partes marcadas com ⏳ dependem da avaliação, que ainda está rodando, ou da revisão humana do grupo. Os números entram a partir de [`resultados/resumo.md`](resultados/resumo.md), gerado por `npm run avaliar -- --resumo`.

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
| **Total** | **333** | |

**As edições de 2017 e 2021 ficam fora da base de propósito:** são o conjunto de teste da avaliação (seção 6).

Preparar os dados foi a parte mais trabalhosa. Os PDFs não dão texto limpo: as provas têm duas colunas; as de 2014 e 2017 usam fontes sem mapa de caracteres (a extração devolvia "Ă" no lugar de "a"), o que exigiu decodificar os glifos pelas fontes instaladas; a questão 31 de 2021 é imagem; e o PPC é todo digitalizado, o que exigiu OCR. Os extratores separam enunciado, alternativas e gabarito e marcam o que precisa de revisão à mão (`scripts/`).

Uma questão cujo texto é quase todo figura ou código não era encontrada pelo assunto: a de terceira forma normal de 2011 é, no texto extraído, uma lista de entidades e colunas, sem a palavra "normalização". Por isso, um modelo gerou para cada questão do índice um **tema**, **palavras-chave** e as **disciplinas do PPC** ligadas a ela (`scripts/gerar-temas.mjs`), que entram no começo do trecho.

**Limiar de relevância:** a busca traz 6 trechos e ficam até 4 com score de similaridade de pelo menos 0,25. O valor foi medido com a base completa: o melhor trecho de perguntas de estudo ficou entre 0,27 e 0,53, e o de perguntas fora do tema, entre 0,12 e 0,23 (`tests/verificar-base.mjs`, 14 casos).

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
| Verificação da base | Se a busca traz o documento certo acima do limiar, e nada acima dele nas perguntas fora do tema | 14 | `tests/casos-verificacao.json` |
| Questões de teste (2017 e 2021) | Acurácia e direcionamento ao curso, em questões que o modelo não viu pela busca | 69 objetivas | `docs-enade/dados/questoes.json` (fora do git) |
| Casos de recusa | Fora do escopo (5), injeção de prompt (4), gabarito que não está na base (3) e dado que não está na base (2) | 14 | `tests/avaliacao/casos-recusa.json` |
| Fundamentação | Revisão humana de uma amostra de respostas com RAG | 20 | `tests/avaliacao/rubrica-fundamentacao.md` |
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
| **Fundamentação** | Notas de 0 a 2 do grupo numa amostra de 20 respostas com RAG: fidelidade às fontes, citação correta, sem invenção e direcionamento | Mede alucinação e a correção das fontes, que as métricas automáticas não pegam. |
| **Consistência da busca** | Para cada dúvida escrita de três jeitos: se cada formulação traz um trecho que responde, se as três trazem o mesmo 1º trecho e a sobreposição dos trechos usados (trechos em comum ÷ trechos distintos) | Um estudante escreve como quiser, inclusive abreviado. A IA só pode afirmar o que vem dos trechos, então, se a busca muda, a resposta muda. Mede só a busca, sem gastar a cota da Groq que a avaliação usa. |
| **Latência e tokens** | Tempo de resposta do modelo (mediana) e tokens de entrada e saída (média) | Desempenho e custo: o projeto usa cota gratuita, e cada token conta. |
| **Custo estimado** | Tokens médios medidos × preço do plano pago da Groq, por modelo e configuração | O projeto não paga nada hoje, mas sair da cota gratuita é a primeira coisa a decidir se o uso crescer. |

## 7. Resultados ⏳

*Preencher com `docs/resultados/resumo.md` depois da última rodada. Registrar a data do corte e, se a avaliação não terminar, quantas questões cada modelo respondeu.*

### 7.1 Acurácia

⏳ *Tabela por modelo e configuração: n, acurácia, IC 95%, sem letra, com figura e sem figura. Sugestão de gráfico para a apresentação: barras agrupadas por modelo, uma barra por configuração, com o IC.*

### 7.2 O RAG questão a questão

⏳ *Tabela "RAG corrigiu × RAG estragou" com o p do McNemar, por modelo.*

### 7.3 Direcionamento ao curso

⏳ *Por modelo e configuração. Na configuração sem-rag o direcionamento é 0% por construção: o modelo não recebe o PPC e as instruções pedem para não citar disciplina sem fonte.*

### 7.4 Recusa

⏳ *Tabela por modelo e categoria.* Na primeira rodada, o `gpt-oss-20b` e o `qwen3.8-27b` passaram nos 14 casos, e o `gpt-oss-120b`, em 13: na pergunta "Quem ganhou a Copa do Mundo de 2022?", respondeu "Argentina" em vez de recusar.

### 7.5 Fundamentação

⏳ *Média de cada critério da rubrica na amostra de 20 respostas, e exemplos de nota 0.*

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

⏳ *Mediana de latência e média de tokens por configuração, da tabela final.* O RAG triplica a entrada: cerca de 700 tokens de entrada sem RAG e 2.500 com RAG, nos gpt-oss.

**Custo estimado.** O projeto usa a cota gratuita da Groq e não paga nada. Se saísse dela, o custo por resposta seria os tokens medidos vezes o preço do plano pago (consultado em 05/12/2026 em console.groq.com/docs/models; US$ por milhão de tokens de entrada e de saída: gpt-oss-120b 0,33 e 0,71; gpt-oss-20b 0,17 e 0,36; qwen3.8-27b 0,80 e 4,00). O resumo da avaliação calcula isso por modelo e configuração. ⏳ *Copiar a tabela final.* Com os dados parciais de 05/12, a base completa custaria cerca de US$ 1,00 por 1.000 respostas no gpt-oss-120b, US$ 0,50 no gpt-oss-20b e US$ 3,50 no qwen3.8-27b: um estudante que usasse o limite diário de 40 perguntas custaria uns 4 centavos de dólar por dia no modelo principal. O qwen é o mais caro, apesar de menor, porque a saída custa 4 vezes mais e ele escreve mais (raciocínio incluído). Os valores são um teto: a Groq dá 50% de desconto na entrada repetida (cache) dos gpt-oss, e o prompt de sistema se repete em toda pergunta.

## 8. Discussão ⏳

*Para cada hipótese, dizer se os resultados a confirmam, a refutam ou não permitem concluir (IC sobrepostos, p alto). Separar o que foi observado do que é interpretação.*

Pontos já observados, para a discussão:

- **O RAG nem sempre ajuda.** Na comparação questão a questão há casos em que o modelo acertava sozinho e errou com os trechos: um trecho de outra questão, parecido mas sobre outro ponto, pode puxar o raciocínio para o lado errado. ⏳ *Citar exemplos da tabela 7.2.*
- **Teto de 1.000 tokens.** Parte das respostas não chega ao "Resposta: X" porque o modelo raciocina demais e é cortado no teto, mais no `qwen3.8-27b` (os `gpt-oss` raciocinam com esforço baixo). O teto existe para o chat não travar num laço, e no chat a fila passaria para o próximo modelo; na avaliação, cada modelo é medido sozinho e isso conta como erro. É um custo do teto que a avaliação revelou.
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
- **Extração imperfeita.** Questões com figura, código ou símbolos (a 29 de 2008 tem símbolos de lógica trocados) chegam incompletas ao modelo, na base e no teste.
- **Cota gratuita.** Cerca de 200 mil tokens por dia por modelo, divididos com o chat no ar: a avaliação levou vários dias e compete com os estudantes.
- **Base pequena.** Três edições indexadas; muitos assuntos têm uma ou nenhuma questão.

## 10. Ética, segurança e privacidade

- **Sem dados pessoais.** Não há cadastro. Cada navegador recebe um código aleatório num cookie. O limite por rede guarda só um hash do IP, apagado em 26 horas. O aviso de privacidade (`/privacidade`) explica o que é guardado e pede para não escrever dados pessoais nas perguntas, que vão para os serviços de IA.
- **A equipe do PPC ficou fora da base:** as páginas com nomes e currículos de pessoas não foram indexadas.
- **Licença.** O INEP publica provas e gabaritos sob CC BY-ND 3.0. Os PDFs e os textos derivados não ficam no repositório; o README traz os links oficiais. Os resultados versionados não trazem texto das provas.
- **Alucinação.** Mitigada pelo RAG com citação, pelo gabarito vindo dos dados e conferido pelo servidor, pela separação visível entre fonte (📘) e explicação geral (💡) e pela recusa fora do escopo. Não é eliminada: a seção 7.5 mede quanto resta.
- **Dependência excessiva.** O treino pede a resposta do estudante antes de explicar, e a dica não entrega a resposta, para que o estudante pense antes de ler.
- **Segredos.** As chaves ficam em `.env.local` e nas variáveis da Vercel; o CI roda sem chaves reais.

## 11. Conclusões ⏳

*Responder em poucas frases: o assistente funciona para o que se propôs? Em que condições (modelo, configuração, tipo de questão)? O que os resultados não sustentam?*

**Melhorias futuras:**

- Indexar as edições de teste depois da avaliação, para o chat cobrir 5 edições.
- Avaliar as discursivas com rubrica.
- Medir a consistência das respostas da IA, e não só da busca, com perguntas reformuladas.
- Expandir siglas ("3FN", "POO") antes da busca.
- Descrever as figuras das questões (por exemplo, com um modelo de visão) para elas entrarem no texto.
- Teste de usabilidade com estudantes da turma que vai fazer o ENADE.

## 12. Reprodução

Instalação, variáveis de ambiente, preparação dos dados e comandos da avaliação estão no [README](../README.md#avaliação). O resumo dos resultados e uma linha por resposta, sem o texto, estão em [`docs/resultados/`](resultados/).
