# Testes

## Verificação técnica da base

Confere se as provas e o PPC foram indexados corretamente no Pinecone: para cada pergunta, se os melhores resultados vêm do documento esperado, com score de similaridade acima do limiar do modelo de embedding. O limiar fica em `src/lib/embeddings.mjs`, junto com o modelo, porque a escala dos scores muda de um modelo para outro. O valor atual, 0,25, foi medido em 04/12/2026 com a base completa: o melhor trecho de perguntas de estudo ficou entre 0,27 e 0,53, e o de perguntas fora do tema, entre 0,12 e 0,23 (detalhes no comentário do limiar).

**O que isto não faz:** avaliar se a resposta final do assistente está correta. Isso é o módulo de avaliação (`npm run avaliar`; ver a seção Avaliação do README), com os casos de recusa e a rubrica de fundamentação em [`avaliacao/`](avaliacao/).

```bash
npm run verificar-base
node tests/verificar-base.mjs --namespace outro   # confere uma base de teste nos mesmos casos
```

Precisa de `PINECONE_API_KEY` e `PINECONE_INDEX_HOST` no `.env.local` (os embeddings vêm do Pinecone Inference). Códigos de saída: `0` tudo certo (ou nenhum caso ainda), `1` algum caso reprovou, `2` não foi possível consultar (tipicamente o limite por minuto do Pinecone Inference).

Para uma consulta avulsa, fora da suíte:

```bash
node scripts/verify-ingest.mjs "sua pergunta" arquivo.pdf
node scripts/verify-ingest.mjs "sua pergunta"            # só lista os resultados
```

### Os casos

Ficam em [`casos-verificacao.json`](casos-verificacao.json). Cada caso tem a pergunta e as fontes aceitas (`formatoDeUmCaso` mostra os campos). Escreva cada pergunta a partir de um trecho real do documento: pergunta vaga casa com vários arquivos e produz reprovação falsa.

- **`fontesAceitas`** aceita mais de um arquivo, para quando dois documentos são resposta legítima.
- **`foraDoTema: true`** marca uma pergunta sem relação com o ENADE (receita, futebol, agricultura): passa se nenhum trecho chegar ao limiar. São esses casos que seguram o limiar: baixá-lo demais faz um deles reprovar.
- **`trechoEsperado`** exige um trecho certo (o id da ingestão, como `questao-2011-Q23`) entre os resultados, acima do limiar, e substitui `fontesAceitas`: os outros resultados não contam (abaixo do limiar o chat já os descarta; acima, podem ser assuntos vizinhos legítimos, como a portaria ao lado de uma questão). Para perguntas que têm uma resposta específica na base, como uma questão que só a busca por tema encontra.
- **`falhaConhecida`** marca um caso que reprova por um problema já documentado: aparece no relatório, mas não derruba a suíte.

## Consistência da busca

`tests/consistencia.mjs` confere se a mesma dúvida, escrita de três jeitos (formal, informal e só palavras-chave), traz os mesmos trechos, com a busca do modo "tirar dúvida". Os casos ficam em [`avaliacao/casos-consistencia.json`](avaliacao/casos-consistencia.json), e o resultado, em `docs/resultados/consistencia.md`. É uma medida, não uma suíte: não reprova. Usa só o Pinecone.

```bash
npm run consistencia
```

## Acessibilidade

`tests/acessibilidade.mjs` abre todas as telas, no celular e no computador, nos temas claro e escuro, e passa o axe-core com as regras WCAG 2.2 A e AA. Reprova com problema grave ou crítico. Roda no CI. À mão, com o servidor no ar (não grava nada no banco, mas o chat consulta o histórico ao abrir):

```bash
npm run acessibilidade
NAVEGADOR=msedge npm run acessibilidade   # com o Edge ou o Chrome da máquina
```

## Cores pelos tokens

`tests/tokens.mjs` reprova cor escrita fora dos tokens de `src/styles/variables.css` (ver `docs/design-system.md`). Roda no CI.

```bash
npm run checar-tokens
```
