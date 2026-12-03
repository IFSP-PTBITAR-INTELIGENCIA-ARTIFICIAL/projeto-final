# Assistente de Estudos para o ENADE

Projeto final da disciplina de Inteligência Artificial (PTBITAR) do IFSP Câmpus Pirituba. É um chat que ajuda estudantes de Análise e Desenvolvimento de Sistemas (ADS) a estudar para o ENADE:

- responde dúvidas sobre questões de provas anteriores e explica o raciocínio;
- confere a resposta com o **gabarito oficial** (que vem dos dados, e não da opinião do modelo);
- indica em quais disciplinas do curso, segundo o PPC, o conteúdo é trabalhado.

As respostas se baseiam em documentos indexados (RAG): provas e gabaritos anteriores do ENADE e o Projeto Pedagógico do Curso. O projeto também mede, com métricas, o quanto o assistente acerta, se fundamenta o que diz nas fontes e se sabe recusar o que está fora delas.

A arquitetura técnica foi reaproveitada do [CultivAI](https://github.com/Grupo-CultivAI/prototipo), projeto de extensão do mesmo câmpus. O tema, a base de documentos, os objetivos e a avaliação são novos.

## Situação

O código agrícola do CultivAI já saiu: cadastro de cultivos, Painel, ZARC, clima, mapas e as checagens agronômicas. O que ficou funciona como base: login, chat com histórico, busca no Pinecone e a fila de modelos da Groq.

Ainda falta:

1. **Ingestão das provas:** uma questão por trecho, com ano, número, gabarito e disciplina como metadados. O PPC é dividido por disciplina. Até lá, o namespace `enade-llama` está vazio, e o chat responde que não encontrou base nas fontes.
2. **Modos do assistente:** tirar dúvidas, explicar uma questão e treino, com o gabarito vindo dos metadados.
3. **Módulo de avaliação:** cada configuração (modelo × sem RAG × RAG só com provas × RAG com provas e PPC), com as edições de teste fora do índice.
4. **Calibrar o limiar de relevância** (`LIMIAR_RELEVANCIA` em `src/lib/embeddings.mjs`) com a base nova.

## Stack

- **Next.js 16** (App Router) + React 19, hospedado na Vercel
- **MongoDB** (Atlas) via `mongoose`: contas, conversas e o registro de cada resposta (fontes, modelo, tokens, tempo)
- **Autenticação:** `bcryptjs` + `jose` (JWT em cookie httpOnly)
- **RAG:**
  - [Pinecone Inference](https://docs.pinecone.io/guides/index-data/create-an-index#embedding-models): embeddings `llama-text-embed-v2`, 768 dimensões (`src/lib/embeddings.mjs`)
  - [Pinecone](https://www.pinecone.io): banco vetorial, namespace `enade-llama`
  - [Groq](https://groq.com): geração, numa fila `gpt-oss-120b` → `gpt-oss-20b` → `qwen3.8-27b` (`src/lib/modelos.ts`). Se um falha, passa do limite ou demora mais de 20 s, o próximo responde
- **Extração dos PDFs:** `unpdf`

## Arquitetura

```
src/
  proxy.ts                  → manda ao login quem abre uma página logada sem sessão válida
  app/
    (public)/               → página inicial, login, cadastro, recuperação de senha, privacidade
    (authed)/
      chatbot/                o chat
      conta/                  dados da conta, troca de senha e exclusão
    api/
      auth/                   login, logout, cadastro, esqueci-senha, reset-password
      llm/                    POST → autentica, aplica o limite de uso e orquestra o RAG
      chat/history/           GET → mensagens da conversa; DELETE → apaga a conversa
      chat/avaliacao/         POST → 👍/👎 numa resposta
      conversas/              GET → lista; POST → nova conversa
      user/                   GET → dados da conta; DELETE → exclui a conta e tudo dela
    componentes/            → catálogo do design system (só no npm run dev)
  components/ui/            → design system (ver docs/design-system.md)
  lib/
    embeddings.mjs            modelo, namespace e limiar da busca
    modelos.ts                fila de modelos de linguagem
    prompt.ts                 instruções da IA, com versão (VERSAO_DO_PROMPT)
    documentos.json           catálogo das fontes: arquivo → título e link
    limites.ts                limite de perguntas por minuto e por dia
    marca.js                  nome do app nas telas
scripts/
  check-pdfs.mjs            → checagem local dos PDFs antes de ingerir (não gasta cota)
  ingest-pdfs.mjs           → extrai o texto, gera os embeddings e indexa no Pinecone (ainda com o corte por tamanho do CultivAI)
  ocr-pdf.ps1               → texto de um PDF com a camada de texto corrompida (só Windows)
  remover-documento.mjs     → tira um documento da base
  verify-ingest.mjs         → consulta avulsa ao Pinecone
  test-integrations.mjs     → testa embeddings, Pinecone e Groq
  relatorio-chat.mjs        → cota da IA, versões do prompt, respostas com 👎 e perguntas com pouca cobertura
tests/                      → verificação da base, acessibilidade e cores (ver tests/README.md)
docs-enade/                 → PDFs das provas e do PPC, baixados à mão (fora do git)
```

### Como o chat responde (`/api/llm`)

1. Autentica pelo cookie e aplica o limite de uso (padrão: 4 perguntas por minuto e 40 por dia, renovado à meia-noite de Brasília).
2. Lê do MongoDB as últimas mensagens da conversa aberta e grava a pergunta.
3. Gera o embedding da pergunta e busca 5 trechos no Pinecone; ficam até 3 com score acima do limiar. Perguntas curtas de continuação ("e a alternativa C?") são juntadas com a anterior antes da busca.
4. Monta o prompt (`src/lib/prompt.ts`): responder só com base nos trechos, citar a fonte com 📘 e dizer que não há base quando não houver.
5. Envia à fila de modelos e grava a resposta com as fontes, o maior score da busca, o modelo, os tokens e o tempo de resposta.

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

PPC: [PPC de ADS do câmpus Pirituba](https://ptb.ifsp.edu.br/images/documentos/PPC-ADS.pdf). Pode não ser a versão vigente: o curso atual começou em 2018 (Resolução 128/2017, ver a [página do curso](https://ptb.ifsp.edu.br/index.php/superiores/ads/sobre)). Confirmar com a coordenação.

## Variáveis de ambiente

Crie um `.env.local` na raiz:

```bash
MONGODB_URI=            # string de conexão do MongoDB
JWT_SECRET=             # segredo para assinar os JWTs (obrigatório)

# IA / RAG
GROQ_API_KEY=           # chave da Groq
PINECONE_API_KEY=       # chave do Pinecone (índice e embeddings)
PINECONE_INDEX_HOST=    # host do índice, sem "https://"
MODELOS_IA=             # opcional; fila "provedor:modelo" separada por vírgula
                        # (padrão: groq:openai/gpt-oss-120b,groq:openai/gpt-oss-20b,groq:qwen/qwen3.8-27b)
NVIDIA_API_KEY=         # opcional; só se um modelo nvidia: entrar em MODELOS_IA
GEMINI_API_KEY=         # opcional; só se um modelo gemini: entrar em MODELOS_IA

# Limites de uso
RATE_LIMIT_PER_MINUTE=  # opcional (padrão: 4)
RATE_LIMIT_PER_DAY=     # opcional (padrão: 40)
LIMITE_CADASTROS_POR_IP= # opcional (padrão: 20 contas novas por IP a cada 15 min)

# Email de recuperação de senha (opcional; sem ele, em desenvolvimento o link aparece no terminal)
SMTP_HOST=
SMTP_PORT=              # padrão 587
SMTP_USER=
SMTP_PASS=
EMAIL_REMETENTE=
APP_URL=                # endereço usado no link do email
```

O índice do Pinecone precisa ter **768 dimensões** e **métrica cosine**.

## Rodando

```bash
npm install
npm run dev             # http://localhost:3000
npm run lint
npm run build
```

**Integração contínua:** a cada PR e a cada push na `main`, o GitHub Actions (`.github/workflows/ci.yml`) roda lint, a checagem de cores, o build, a checagem de tipos e a de acessibilidade, com um MongoDB descartável e um `JWT_SECRET` falso. Nenhuma chave real fica no GitHub.
