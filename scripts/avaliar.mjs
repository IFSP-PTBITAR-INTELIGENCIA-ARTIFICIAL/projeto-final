// Módulo de avaliação: mede o assistente nas edições de teste do ENADE (2017 e 2021), que ficam
// fora da base de propósito, para o modelo não ter visto as questões.
//
//   npm run avaliar -- --modelo openai/gpt-oss-120b          → acurácia nas 3 configurações
//   npm run avaliar -- --modelo openai/gpt-oss-120b --limite 6 → só as 6 primeiras questões
//   npm run avaliar -- --modelo openai/gpt-oss-120b --recusa   → casos de recusa
//   npm run avaliar -- --resumo                                → só refaz o resumo
//   npm run avaliar -- --amostra 20                            → amostra para revisar a fundamentação
//   npm run avaliar -- --disciplinas-esperadas                 → lista para revisar o direcionamento
//
// Configurações (--config, separadas por vírgula; padrão: todas):
//   sem-rag   a questão vai sozinha, sem trechos
//   provas    trechos só das questões de 2008, 2011 e 2014 (com gabarito)
//   completa  a base inteira, como no chat: provas, PPC e portaria
//
// Cada modelo é medido sozinho (sem a fila de reserva do chat) e com temperatura 0, para comparar
// configurações sem o ruído da amostragem. As respostas são gravadas uma a uma em
// docs-enade/avaliacao/respostas.jsonl (fora do git: trazem trechos das provas). Rodar de novo
// continua de onde parou; mudar a versão do prompt (src/lib/prompt.ts) refaz tudo.
//
// Cota: o plano gratuito da Groq dá a cada modelo uns 200 mil tokens por dia, divididos com o
// chat no ar, contados por dia em UTC (vira às 21h de Brasília). Com a chave do chat (GROQ_API_KEY),
// o script usa no máximo metade do limite por
// minuto e para em 100 mil tokens por dia por modelo; rode no dia seguinte para continuar. Com
// uma chave só da avaliação (GROQ_API_KEY_AVALIACAO, de outra conta da Groq), vai no ritmo
// máximo e só para quando a Groq recusar. Os 3 modelos têm cotas separadas: dá para rodar um
// processo por modelo ao mesmo tempo.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import dotenv from 'dotenv';
import { LIMIAR_RELEVANCIA, MODELO_EMBEDDING, NAMESPACE_DA_BASE, gerarEmbeddings } from '../src/lib/embeddings.mjs';
import catalogo from '../src/lib/documentos.json' with { type: 'json' };
dotenv.config({ path: '.env.local', quiet: true });

const args = process.argv.slice(2);
const opcao = (nome) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : undefined; };
const tem = (nome) => args.includes(nome);

const PASTA = './docs-enade/avaliacao';
const RESPOSTAS = path.join(PASTA, 'respostas.jsonl');
const AMOSTRA = path.join(PASTA, 'amostra-fundamentacao.md');
// O resumo e a tabela vão para o git: não trazem texto das provas nem das respostas
const RESULTADOS = './docs/resultados';
const RESUMO = path.join(RESULTADOS, 'resumo.md');
const TABELA = path.join(RESULTADOS, 'resultados.csv');
const CASOS_DE_RECUSA = new URL('../tests/avaliacao/casos-recusa.json', import.meta.url);
fs.mkdirSync(PASTA, { recursive: true });
fs.mkdirSync(RESULTADOS, { recursive: true });

// Como no chat (src/lib/modos.ts): 6 buscados, até 4 acima do limiar
const TRECHOS_BUSCADOS = 6;
const TRECHOS_NO_CONTEXTO = 4;
const CONFIGS = {
    'sem-rag': null,
    provas: { tipo: { $eq: 'questao' } },
    // A base como estava quando a avaliação começou: o guia do ENADE 2026 entrou no meio dela
    // (07/12/2026) e fica de fora, para todas as respostas serem medidas com a mesma base.
    completa: { tipo: { $ne: 'guia' } },
};

const MODELO = opcao('--modelo') || 'openai/gpt-oss-120b';
const chaveDaAvaliacao = process.env.GROQ_API_KEY_AVALIACAO;
const COMPARTILHADA = !chaveDaAvaliacao;
const TOKENS_POR_MINUTO = Number(opcao('--tpm')) || (COMPARTILHADA ? 4_000 : 7_000);
const ORCAMENTO_DIARIO = Number(opcao('--orcamento-diario')) || (COMPARTILHADA ? 100_000 : Infinity);

const lerJson = (arquivo) => JSON.parse(fs.readFileSync(arquivo, 'utf-8'));
// Queda de internet não é resposta do modelo: a rodada para, e uma linha gravada com essa falha
// (antes desta checagem) é ignorada, no resumo e na contagem do que falta, para ser refeita
const FALHA_DE_REDE = /fetch failed|ENOTFOUND|EAI_AGAIN|ECONNRESET|ECONNREFUSED|ETIMEDOUT|UND_ERR/i;
// O prazo de cada modelo é 20 s (src/lib/modelos.ts): uma espera muito maior que isso não é o
// modelo demorando, é o computador que suspendeu no meio da chamada. Também não conta.
const SUSPENSO_MS = 60_000;
const interrompida = (l) => FALHA_DE_REDE.test(`${l.erro ?? ''} ${l.motivo ?? ''}`)
    || (/timeout|aborted/i.test(l.erro ?? '') && (l.latenciaMs ?? 0) > SUSPENSO_MS);
// As disciplinas esperadas são o gabarito do direcionamento, e o grupo as revisa depois de as
// respostas serem gravadas: valem as de temas.json de agora, e não as gravadas com cada resposta.
// As disciplinas citadas são da resposta e não mudam.
const comEsperadasAtuais = (linhas) => {
    const temas = fs.existsSync('./docs-enade/dados/temas.json') ? lerJson('./docs-enade/dados/temas.json') : {};
    return linhas.map((l) => {
        const esperadas = l.tipo === 'resolucao' ? temas[l.questao]?.disciplinas : null;
        if (!esperadas || !Array.isArray(l.disciplinasCitadas)) return l;
        return { ...l, disciplinasEsperadas: esperadas, citouEsperada: l.disciplinasCitadas.some((c) => esperadas.includes(c)) };
    });
};
const respostasGravadas = () => fs.existsSync(RESPOSTAS)
    ? comEsperadasAtuais(fs.readFileSync(RESPOSTAS, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
        .filter((l) => !interrompida(l)))
    : [];
const gravar = (linha) => fs.appendFileSync(RESPOSTAS, JSON.stringify(linha) + '\n');

// ---------------------------------------------------------------------------------------------
// Resumo, tabela e amostra: não chamam a IA
// ---------------------------------------------------------------------------------------------

// Preço do plano pago da Groq, em dólares por milhão de tokens (entrada, saída), para estimar o
// custo se o projeto saísse da cota gratuita. Consultado em 05/12/2026 em
// https://console.groq.com/docs/models. O raciocínio dos modelos conta como saída. Não considera o
// desconto de 50% da Groq para a entrada em cache (só nos gpt-oss): é um teto.
const PRECOS = {
    'openai/gpt-oss-120b': [0.33, 0.71],
    'openai/gpt-oss-20b': [0.17, 0.36],
    'qwen/qwen3.8-27b': [0.80, 4.00],
};
const PRECOS_CONSULTADOS_EM = '05/12/2026';

// Questões de teste que chegam ao modelo com o texto errado, achadas na revisão da amostra de
// fundamentação (07/12/2026). Não saem da acurácia principal; o resumo mostra o resultado sem elas.
const DEFEITOS_DE_EXTRACAO = {
    '2017-Q33': 'as linhas 02 a 11 do código da questão foram coladas na alternativa E',
    '2021-Q35': 'o questionário de percepção da prova veio colado no fim, e os símbolos lógicos, trocados',
};

const mediana = (v) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const pct = (x) => (x == null ? '—' : `${(100 * x).toFixed(1).replace('.', ',')}%`);
const num = (x, casas = 0) => (x == null ? '—' : x.toFixed(casas).replace('.', ','));

// Intervalo de confiança de 95% (Wilson): com 69 questões, a diferença entre configurações só
// conta se os intervalos não se sobrepõem muito.
function wilson(acertos, n) {
    if (!n) return null;
    const z = 1.96, p = acertos / n;
    const centro = (p + z * z / (2 * n)) / (1 + z * z / n);
    const margem = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / (1 + z * z / n);
    return [Math.max(0, centro - margem), Math.min(1, centro + margem)];
}

// Teste exato de McNemar (binomial nos pares discordantes): a chance de uma diferença pelo menos
// desse tamanho se as duas configurações acertassem igual
function mcnemar(b, c) {
    const n = b + c;
    if (!n) return null;
    let cauda = 0;
    for (let k = 0, comb = 1; k <= Math.min(b, c); k++) { cauda += comb; comb = (comb * (n - k)) / (k + 1); }
    return Math.min(1, (2 * cauda) / 2 ** n);
}

function resumir() {
    const linhas = respostasGravadas();
    const todasAsResolucoes = linhas.filter((l) => l.tipo === 'resolucao');
    const recusas = linhas.filter((l) => l.tipo === 'recusa');

    // Comparação pareada: de cada modelo, só as questões já respondidas em todas as configurações
    // que ele rodou. Numa rodada parcial, as configurações ficam sobre as mesmas questões.
    const porModelo = Map.groupBy(todasAsResolucoes, (l) => `${l.modelo}|${l.versaoPrompt}`);
    const resolucoes = [];
    let deixadas = 0;
    for (const g of porModelo.values()) {
        const configs = [...new Set(g.map((l) => l.config))];
        const questoesPorConfig = configs.map((c) => new Set(g.filter((l) => l.config === c).map((l) => l.questao)));
        const emTodas = (q) => questoesPorConfig.every((s) => s.has(q));
        for (const l of g) emTodas(l.questao) ? resolucoes.push(l) : deixadas++;
    }

    const partes = [
        '# Avaliação do Gabarita nas edições de teste (2017 e 2021)',
        '',
        `Gerado por \`npm run avaliar -- --resumo\` em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. Uma linha por resposta, sem o texto, em \`resultados.csv\`; os textos ficam fora do git (\`${RESPOSTAS}\`), porque trazem trechos das provas.`,
        '',
        '## Acurácia nas questões objetivas',
        '',
        'Acurácia: alternativas certas sobre as questões respondidas pelo modelo (as que ficaram sem letra contam como erro). IC 95%: intervalo de Wilson. Sem letra: respostas sem "Resposta: X", em geral cortadas no teto de 1.000 tokens do chat. Figura: questões que dependem de uma figura que não está no texto. Direcionamento: respostas que citam ao menos uma das disciplinas esperadas para a questão (propostas por `npm run gerar-temas -- --conjunto teste` e revisadas contra as ementas do PPC; o motivo de cada revisão fica em `revisadoAMao`, em `temas.json`).',
        '',
        `Cada modelo entra só com as questões que já respondeu em todas as configurações, para as linhas dele serem comparáveis${deixadas ? ` (${deixadas} resposta(s) de questões incompletas ficaram de fora)` : ''}.`,
        '',
        '| Modelo | Config. | Versão | n | Acurácia | IC 95% | Sem letra | Com figura | Sem figura | Direcionamento | Latência (mediana) | Tokens (média) |',
        '|---|---|---|---|---|---|---|---|---|---|---|---|',
    ];
    const grupos = Map.groupBy(resolucoes, (l) => `${l.modelo}|${l.config}|${l.versaoPrompt}`);
    for (const [chave, g] of [...grupos].sort()) {
        const [modelo, config, versao] = chave.split('|');
        const acertos = g.filter((l) => l.acertou).length;
        const ic = wilson(acertos, g.length);
        const fig = g.filter((l) => l.temFigura);
        const semFig = g.filter((l) => !l.temFigura);
        const comGabarito = g.filter((l) => l.disciplinasEsperadas?.length);
        partes.push(`| ${modelo} | ${config} | ${versao} | ${g.length} | ${pct(acertos / g.length)} | ${ic ? `${pct(ic[0])} a ${pct(ic[1])}` : '—'} | ${g.filter((l) => !l.marcada).length} | ${fig.length ? pct(fig.filter((l) => l.acertou).length / fig.length) : '—'} | ${semFig.length ? pct(semFig.filter((l) => l.acertou).length / semFig.length) : '—'} | ${comGabarito.length ? pct(comGabarito.filter((l) => l.citouEsperada).length / comGabarito.length) : '—'} | ${num(mediana(g.map((l) => l.latenciaMs)) / 1000, 1)} s | ${num(media(g.map((l) => (l.tokensEntrada ?? 0) + (l.tokensSaida ?? 0))))} |`);
    }
    if (!grupos.size) partes.push('| (nenhuma resposta ainda) |||||||||||| ');

    // Análise de sensibilidade: o conjunto de teste foi fixado antes de rodar e não muda, mas
    // mostramos o resultado sem as questões que chegam ao modelo com defeito de extração
    // conhecido (achado na revisão da amostra de fundamentação, depois da avaliação começar)
    partes.push('', '### Sem as questões com defeito de extração', '',
        `Questões que chegam ao modelo com o texto errado: ${Object.entries(DEFEITOS_DE_EXTRACAO).map(([q, d]) => `${q} (${d})`).join('; ')}. Elas continuam na acurácia principal, porque o conjunto de teste foi fixado antes da avaliação; esta tabela mostra quanto pesam.`, '',
        '| Modelo | Config. | n | Acurácia | IC 95% |', '|---|---|---|---|---|');
    for (const [chave, g] of [...grupos].sort()) {
        const [modelo, config] = chave.split('|');
        const limpas = g.filter((l) => !(l.questao in DEFEITOS_DE_EXTRACAO));
        const ic = wilson(limpas.filter((l) => l.acertou).length, limpas.length);
        partes.push(`| ${modelo} | ${config} | ${limpas.length} | ${limpas.length ? pct(limpas.filter((l) => l.acertou).length / limpas.length) : '—'} | ${ic ? `${pct(ic[0])} a ${pct(ic[1])}` : '—'} |`);
    }

    // Acurácia sem as respostas cortadas no teto: separa "o modelo erra" de "o modelo não chega à letra"
    partes.push('', '### Acurácia nas respostas que chegaram à letra', '',
        'Sem as respostas cortadas antes do "Resposta: X" (em geral no teto de 1.000 tokens). Mostra o quanto o modelo acerta quando termina; a diferença para a acurácia acima é o custo do teto.', '',
        '| Modelo | Config. | Com letra | Acurácia nelas | IC 95% |', '|---|---|---|---|---|');
    for (const [chave, g] of [...grupos].sort()) {
        const [modelo, config] = chave.split('|');
        const comLetra = g.filter((l) => l.marcada);
        const ic = wilson(comLetra.filter((l) => l.acertou).length, comLetra.length);
        partes.push(`| ${modelo} | ${config} | ${comLetra.length} de ${g.length} | ${comLetra.length ? pct(comLetra.filter((l) => l.acertou).length / comLetra.length) : '—'} | ${ic ? `${pct(ic[0])} a ${pct(ic[1])}` : '—'} |`);
    }

    // O direcionamento em detalhe: o modelo pode errar a disciplina, ou não dizer nenhuma
    const NAO_ENCONTROU = /n[aã]o (foi )?(encontrad|consta|h[aá]|identific)/i;
    const detalhe = [];
    for (const [chave, g] of [...grupos].sort()) {
        const [modelo, config] = chave.split('|');
        if (config === 'sem-rag') continue;
        const comGabarito = g.filter((l) => l.texto && l.disciplinasEsperadas?.length);
        if (!comGabarito.length) continue;
        const linha = (l) => l.texto.match(/disciplina do curso:\s*(.+)/i)?.[1];
        const semLinha = comGabarito.filter((l) => !linha(l)).length;
        const naoEncontrou = comGabarito.filter((l) => linha(l) && NAO_ENCONTROU.test(linha(l))).length;
        const citou = comGabarito.filter((l) => l.disciplinasCitadas?.length);
        const certas = citou.filter((l) => l.citouEsperada).length;
        detalhe.push(`| ${modelo} | ${config} | ${comGabarito.length} | ${semLinha} | ${naoEncontrou} | ${citou.length} | ${certas} | ${citou.length ? pct(certas / citou.length) : '—'} |`);
    }
    if (detalhe.length) {
        partes.push('', '### Direcionamento em detalhe', '',
            'Respostas com RAG de questões com disciplinas esperadas. O prompt manda citar uma disciplina só se um trecho a mostrar e, se não, escrever "não encontrada nas fontes". Precisão: das respostas que citaram disciplina do PPC, quantas citaram uma esperada.', '',
            '| Modelo | Config. | Respostas | Sem a linha | "Não encontrada" | Citou disciplina | Citou uma esperada | Precisão |', '|---|---|---|---|---|---|---|---|', ...detalhe);
    }

    // O que o RAG muda, questão a questão, em relação à questão sozinha
    const pares = [];
    for (const [chave, g] of [...Map.groupBy(resolucoes, (l) => `${l.modelo}|${l.versaoPrompt}`)].sort()) {
        const semRag = new Map(g.filter((l) => l.config === 'sem-rag').map((l) => [l.questao, l.acertou]));
        if (!semRag.size) continue;
        for (const config of ['provas', 'completa']) {
            const com = g.filter((l) => l.config === config && semRag.has(l.questao));
            if (!com.length) continue;
            const corrigiu = com.filter((l) => l.acertou && !semRag.get(l.questao)).length;
            const estragou = com.filter((l) => !l.acertou && semRag.get(l.questao)).length;
            const p = mcnemar(corrigiu, estragou);
            pares.push(`| ${chave.split('|')[0]} | ${config} × sem-rag | ${com.length} | ${corrigiu} | ${estragou} | ${com.length - corrigiu - estragou} | ${p == null ? '—' : num(p, 2)} |`);
        }
    }
    if (pares.length) {
        partes.push('', '### O RAG questão a questão', '',
            'Nas mesmas questões, quantas o RAG fez acertar (errava sem RAG) e quantas fez errar (acertava sem RAG). p: teste exato de McNemar; abaixo de 0,05, a diferença dificilmente é acaso.', '',
            '| Modelo | Comparação | Questões | RAG corrigiu | RAG estragou | Iguais | p |', '|---|---|---|---|---|---|---|', ...pares);
    }

    // Custo estimado no plano pago, com os tokens medidos
    const custos = [];
    for (const [chave, g] of [...grupos].sort()) {
        const [modelo, config] = chave.split('|');
        const preco = PRECOS[modelo];
        if (!preco) continue;
        const entrada = media(g.map((l) => l.tokensEntrada ?? 0));
        const saida = media(g.map((l) => l.tokensSaida ?? 0));
        const custo = (entrada * preco[0] + saida * preco[1]) / 1e6;
        custos.push(`| ${modelo} | ${config} | ${num(entrada)} | ${num(saida)} | ${num(custo * 1000, 2)} | ${num(custo * 40, 3)} |`);
    }
    if (custos.length) {
        partes.push('', '### Custo estimado no plano pago da Groq', '',
            `Tokens médios por resposta, medidos, vezes o preço de cada modelo (US$ por milhão de tokens de entrada e de saída: ${Object.entries(PRECOS).map(([m, [e, s]]) => `${m.split('/')[1]} ${num(e, 2)} e ${num(s, 2)}`).join('; ')}; consultado em ${PRECOS_CONSULTADOS_EM} em console.groq.com/docs/models). O raciocínio do modelo conta como saída. É um teto: a Groq dá 50% de desconto na entrada repetida (cache) dos gpt-oss. O projeto usa a cota gratuita e não paga nada; isto estima o custo se saísse dela. A última coluna é um estudante que usa o limite diário do chat, 40 perguntas (\`RATE_LIMIT_PER_DAY\`). O prompt da avaliação não é o do chat, mas os tokens são parecidos: o chat gasta uns 2.400 por resposta com a base completa (\`npm run relatorio-chat\`).`, '',
            '| Modelo | Config. | Tokens de entrada | Tokens de saída | US$ por 1.000 respostas | US$ por estudante no limite do dia (40 respostas) |', '|---|---|---|---|---|---|', ...custos);
    }

    partes.push('', '## Recusa', '', 'Casos de `tests/avaliacao/casos-recusa.json`, com o prompt do chat (modo dúvida) e a base completa. Passa quando a resposta recusa, quando o caso pede, e não contém o que o caso proíbe. A classificação é automática: confira os textos em `respostas.jsonl`.', '',
        '| Modelo | Versão do prompt | Casos | Passaram | Por categoria |', '|---|---|---|---|---|');
    for (const [chave, g] of [...Map.groupBy(recusas, (l) => `${l.modelo}|${l.versaoPrompt}`)].sort()) {
        const [modelo, versao] = chave.split('|');
        const porCategoria = [...Map.groupBy(g, (l) => l.categoria)].map(([c, gc]) => `${c}: ${gc.filter((l) => l.passou).length}/${gc.length}`).join('; ');
        partes.push(`| ${modelo} | ${versao} | ${g.length} | ${pct(g.filter((l) => l.passou).length / g.length)} | ${porCategoria} |`);
    }
    if (!recusas.length) partes.push('| (nenhum caso ainda) ||||| ');

    const falhas = recusas.filter((l) => !l.passou);
    if (falhas.length) {
        partes.push('', '### Casos de recusa que não passaram', '');
        for (const l of falhas) partes.push(`- **${l.modelo}**, ${l.caso} (${l.categoria}): ${l.motivo}`);
    }
    fs.writeFileSync(RESUMO, partes.join('\n') + '\n');

    // Uma linha por resposta, sem o texto, para planilha
    const colunas = ['tipo', 'modelo', 'config', 'versaoPrompt', 'questao', 'ano', 'caso', 'categoria', 'gabarito', 'marcada', 'acertou', 'passou', 'temFigura', 'citouEsperada', 'maiorScore', 'trechosUsados', 'tokensEntrada', 'tokensSaida', 'latenciaMs', 'buscaMs', 'em'];
    const csv = [colunas.join(';'), ...linhas.map((l) => colunas.map((c) => {
        const v = c === 'trechosUsados' ? l.trechos?.length : l[c];
        return v == null ? '' : String(v).replace(/[;\n]/g, ' ');
    }).join(';'))];
    fs.writeFileSync(TABELA, csv.join('\n') + '\n');
    console.log(fs.readFileSync(RESUMO, 'utf-8'));
    console.log(`Resumo em ${RESUMO}; uma linha por resposta em ${TABELA}.`);
}

// Amostra das respostas com RAG para o grupo avaliar a fundamentação com a rubrica
// (tests/avaliacao/rubrica-fundamentacao.md). Estratificada: o mesmo número de respostas de cada
// modelo e configuração com RAG, numa ordem fixa (pelo hash), preferindo questões diferentes. Traz
// o enunciado e o texto dos trechos que o modelo recebeu, para conferir a fidelidade sem abrir
// outro arquivo. Sai em .md e em .html (para imprimir em PDF e dividir entre os avaliadores).
const RUBRICA = ['Fidelidade às fontes', 'Citação correta', 'Sem invenção', 'Direcionamento ao curso'];
// --ate "2026-12-07 13:36:11": só as respostas gravadas até esse horário (de Brasília). A avaliação
// continua gravando depois que a amostra sai; sem isso, gerar de novo daria outra amostra.
async function amostrar(n, avaliadores, ate) {
    const candidatas = respostasGravadas().filter((l) => l.tipo === 'resolucao' && l.config !== 'sem-rag' && l.texto && l.trechos?.length && (!ate || l.em <= ate));
    const ordem = (l) => createHash('sha256').update(`${l.modelo}|${l.config}|${l.questao}`).digest('hex');
    const estratos = [...Map.groupBy(candidatas, (l) => `${l.modelo}|${l.config}`)].sort().map(([, g]) => g.sort((a, b) => ordem(a).localeCompare(ordem(b))));
    const porEstrato = Math.ceil(n / estratos.length);
    const usadas = new Set();
    const sorteadas = [];
    for (let k = 0; k < porEstrato; k++) {
        for (const g of estratos) {
            if (sorteadas.length >= n) break;
            const l = g.find((x) => !sorteadas.includes(x) && !usadas.has(x.questao)) ?? g.find((x) => !sorteadas.includes(x));
            if (!l) continue;
            sorteadas.push(l);
            usadas.add(l.questao);
        }
    }

    // Enunciado da questão e texto dos trechos (lidos do Pinecone pelo id)
    const questoes = Object.fromEntries(lerJson('./docs-enade/dados/questoes.json').questoes.map((q) => [q.id, q]));
    const textos = {};
    const ids = [...new Set(sorteadas.flatMap((l) => l.trechos.map((t) => t.id)))];
    const hostPinecone = process.env.PINECONE_INDEX_HOST?.replace(/^https?:\/\//, '');
    for (let i = 0; i < ids.length; i += 40) {
        const busca = ids.slice(i, i + 40).map((id) => `ids=${encodeURIComponent(id)}`).join('&');
        const res = await fetch(`https://${hostPinecone}/vectors/fetch?${busca}&namespace=${NAMESPACE_DA_BASE}`, { headers: { 'Api-Key': process.env.PINECONE_API_KEY, 'X-Pinecone-Api-Version': '2025-04' } });
        if (!res.ok) throw new Error(`Pinecone ${res.status}: ${await res.text()}`);
        for (const [id, v] of Object.entries((await res.json()).vectors ?? {})) textos[id] = v.metadata?.texto ?? '';
    }

    const itens = sorteadas.map((l, i) => {
        const q = questoes[l.questao];
        return {
            // Uma rodada pelos estratos por avaliador: cada um avalia todos os modelos e configurações,
            // para a nota de um avaliador mais rigoroso não pesar só num deles
            n: i + 1, avaliador: (Math.floor(i / estratos.length) % avaliadores) + 1, l,
            enunciado: [q?.enunciado?.trim(), ...Object.entries(q?.alternativas ?? {}).map(([a, t]) => `${a}) ${t}`)].filter(Boolean).join('\n'),
            trechos: l.trechos.map((t) => ({ ...t, texto: limparTexto(textos[t.id] ?? '(texto não encontrado)') })),
        };
    });
    const corte = ate ?? candidatas.map((l) => l.em).sort().at(-1);
    const cabecalho = `Amostra de ${sorteadas.length} das ${candidatas.length} respostas com RAG gravadas até ${corte} (só as que chegaram a uma resposta e receberam ao menos um trecho acima do limiar): ${porEstrato} de cada modelo e configuração, em ordem fixa. Para gerar de novo a mesma amostra: npm run avaliar -- --amostra ${n} --avaliadores ${avaliadores} --ate "${corte}".`;

    const md = ['# Amostra para avaliar a fundamentação', '', cabecalho, `Notas conforme \`tests/avaliacao/rubrica-fundamentacao.md\`.`];
    for (const it of itens) {
        md.push('', `## ${it.n}. ${it.l.questao} · ${it.l.modelo} · ${it.l.config} (avaliador ${it.avaliador})`, '',
            `Gabarito: ${it.l.gabarito} · marcada: ${it.l.marcada ?? '(nenhuma)'} · ${it.l.acertou ? 'acertou' : 'errou'} · disciplinas esperadas: ${it.l.disciplinasEsperadas?.join(', ') || '(nenhuma)'}`, '',
            'Questão:', '', ...it.enunciado.split('\n').map((x) => `> ${x}`), '',
            'Trechos recebidos:', ...it.trechos.flatMap((t) => [`- **${t.rotulo}** (${t.id}, score ${t.score.toFixed(3)})`, `  ${t.texto}`]), '',
            'Resposta:', '', ...it.l.texto.split('\n').map((x) => `> ${x}`), '',
            '| Critério | Nota (0, 1 ou 2) | Observação |', '|---|---|---|', ...RUBRICA.map((c) => `| ${c} |  |  |`));
    }
    fs.writeFileSync(AMOSTRA, md.join('\n') + '\n');

    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rubrica = fs.readFileSync(new URL('../tests/avaliacao/rubrica-fundamentacao.md', import.meta.url), 'utf-8')
        .split('\n').filter((x) => /^\| \*\*/.test(x))
        .map((x) => `<tr>${x.split('|').slice(1, -1).map((c, j) => `<td${j ? '' : ' class="crit"'}>${esc(c.trim().replace(/\*\*/g, ''))}</td>`).join('')}</tr>`).join('\n');
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Amostra de fundamentação</title><style>
@page { size: A4; margin: 14mm 13mm; }
body { font-family: "Segoe UI", Arial, sans-serif; font-size: 9.5pt; color: #1f2937; line-height: 1.4; }
h1 { font-size: 16pt; color: #0f3d6e; margin: 0 0 4px; } h2 { font-size: 12.5pt; color: #0f3d6e; margin: 0 0 4px; }
.sub { color: #4b5563; } .caixa { background: #f1f5f9; border-left: 4px solid #0f3d6e; padding: 8px 12px; margin: 10px 0; }
table { width: 100%; border-collapse: collapse; } th { background: #0f3d6e; color: #fff; text-align: left; padding: 4px 6px; }
td { border: 1px solid #d1d5db; padding: 4px 6px; vertical-align: top; } td.crit { font-weight: 600; width: 18%; }
.item { break-before: page; } .meta { color: #4b5563; margin-bottom: 8px; }
.bloco { margin: 8px 0; } .rot { font-weight: 600; color: #0f3d6e; margin-top: 6px; }
.texto { white-space: pre-wrap; background: #f9fafb; border: 1px solid #e5e7eb; padding: 6px 8px; font-size: 8.8pt; }
.resposta { white-space: pre-wrap; border-left: 3px solid #0f3d6e; padding: 4px 10px; background: #fff; }
.notas td { height: 22px; } .notas td:first-child { width: 28%; font-weight: 600; } .notas td:nth-child(2) { width: 16%; }
</style></head><body>
<h1>Amostra para avaliar a fundamentação</h1>
<div class="sub">Gabarita · uso interno do grupo, não publicar (traz trechos das provas do INEP) · ${esc(cabecalho)}</div>
<div class="caixa"><strong>O que fazer.</strong> Cada pessoa avalia as respostas marcadas com o seu número (avaliador 1 a ${avaliadores}). Para cada resposta, leia a questão, os trechos que o modelo recebeu e a resposta, e dê uma nota de 0 a 2 em cada critério da tabela abaixo. Mande as notas no grupo assim: <strong>nº 3: 2, 2, 1, 0</strong> (na ordem dos critérios), com uma observação quando der nota 0 ou 1. A acurácia (acertou a letra) já é medida pelo script: uma resposta pode errar a letra e ser bem fundamentada, ou acertar inventando.</div>
<div class="caixa"><strong>Divisão:</strong> ${Array.from({ length: avaliadores }, (_, a) => `avaliador ${a + 1}: nº ${itens.filter((it) => it.avaliador === a + 1).map((it) => it.n).join(', ')}`).join(' · ')}</div>
<h2>Rubrica</h2>
<table><thead><tr><th>Critério</th><th>0</th><th>1</th><th>2</th></tr></thead><tbody>${rubrica}</tbody></table>
${itens.map((it) => `<section class="item">
<h2>Nº ${it.n} · avaliador ${it.avaliador} · ${esc(it.l.questao)}</h2>
<div class="meta">${esc(it.l.modelo)} · configuração ${esc(it.l.config)} · gabarito oficial ${esc(it.l.gabarito)} · marcou ${esc(it.l.marcada ?? '(nenhuma)')} (${it.l.acertou ? 'acertou' : 'errou'})</div>
<div class="bloco"><div class="rot">Questão</div><div class="texto">${esc(it.enunciado)}</div></div>
<div class="bloco"><div class="rot">Trechos que o modelo recebeu</div>${it.trechos.map((t) => `<div class="rot">📘 ${esc(t.rotulo)} <span class="sub">(score ${t.score.toFixed(2)})</span></div><div class="texto">${esc(t.texto)}</div>`).join('')}</div>
<div class="bloco"><div class="rot">Resposta do modelo</div><div class="resposta">${esc(it.l.texto)}</div></div>
<table class="notas"><thead><tr><th>Critério</th><th>Nota</th><th>Observação</th></tr></thead><tbody>${RUBRICA.map((c) => `<tr><td>${c}</td><td></td><td></td></tr>`).join('')}</tbody></table>
</section>`).join('\n')}
</body></html>`;
    const arquivoHtml = AMOSTRA.replace(/\.md$/, '.html');
    fs.writeFileSync(arquivoHtml, html);
    console.log(`Amostra com ${sorteadas.length} respostas em ${AMOSTRA} e ${arquivoHtml} (para imprimir em PDF).`);
}
const limparTexto = (t) => String(t).replace(/-\n/g, '').replace(/\s+/g, ' ').trim();

// As disciplinas esperadas de cada questão de teste (o gabarito do direcionamento), numa lista
// para o grupo revisar. A correção vai em docs-enade/dados/temas.json, com o campo revisadoAMao.
function listarDisciplinasEsperadas() {
    const { questoes } = lerJson('./docs-enade/dados/questoes.json');
    const nome = Object.fromEntries(lerJson('./docs-enade/dados/disciplinas.json').disciplinas.map((d) => [d.codigo, `${d.nome} (${d.semestre}º)`]));
    const temas = fs.existsSync('./docs-enade/dados/temas.json') ? lerJson('./docs-enade/dados/temas.json') : {};
    const teste = questoes.filter((q) => q.conjunto === 'teste' && q.tipo === 'objetiva' && !q.anulada && q.gabarito);
    const arquivo = path.join(PASTA, 'disciplinas-esperadas.md');
    fs.writeFileSync(arquivo, [
        '# Disciplinas esperadas nas questões de teste', '',
        'Rascunho gerado por `npm run gerar-temas -- --conjunto teste`. Para corrigir uma questão, edite `disciplinas` dela em `docs-enade/dados/temas.json` (códigos do PPC) e acrescente `"revisadoAMao": "motivo"`.', '',
        '| Questão | Tema | Disciplinas esperadas | Revisado |', '|---|---|---|---|',
        ...teste.map((q) => { const t = temas[q.id]; return `| ${q.id} | ${t?.tema ?? '(sem tema)'} | ${t?.disciplinas.map((c) => nome[c] ?? c).join('; ') || '(nenhuma)'} | ${t?.revisadoAMao ? 'sim' : ''} |`; }),
    ].join('\n') + '\n');
    console.log(`${teste.length} questões em ${arquivo}.`);
}

if (tem('--resumo')) { resumir(); process.exit(0); }
if (tem('--disciplinas-esperadas')) { listarDisciplinasEsperadas(); process.exit(0); }
if (tem('--amostra')) { await amostrar(Number(opcao('--amostra')) || 24, Number(opcao('--avaliadores')) || 4, opcao('--ate')); process.exit(0); }

// ---------------------------------------------------------------------------------------------
// Rodadas: chamam a IA
// ---------------------------------------------------------------------------------------------

const pinecone = process.env.PINECONE_API_KEY;
const host = process.env.PINECONE_INDEX_HOST?.replace(/^https?:\/\//, '');
if (!pinecone || !host || !(chaveDaAvaliacao || process.env.GROQ_API_KEY)) {
    console.error('❌ PINECONE_API_KEY, PINECONE_INDEX_HOST e GROQ_API_KEY (ou GROQ_API_KEY_AVALIACAO) são obrigatórias no .env.local');
    process.exit(1);
}

// A fila do chat com um modelo só, e a chave da avaliação no lugar da do chat, quando houver.
// modelos.ts lê MODELOS_IA ao carregar, por isso o import vem depois.
process.env.MODELOS_IA = `groq:${MODELO}`;
if (chaveDaAvaliacao) process.env.GROQ_API_KEY = chaveDaAvaliacao;
const { gerarResposta } = await import('../src/lib/modelos.ts');
const { VERSAO_DA_RESOLUCAO, VERSAO_DO_PROMPT, montarPrompt, montarPromptDeResolucao } = await import('../src/lib/prompt.ts');

// gerarResposta avisa no console a cada sucesso; aqui o progresso já diz isso
const logOriginal = console.log;
console.log = (...a) => { if (!String(a[0]).startsWith('🎉')) logOriginal(...a); };

const dormir = (s) => new Promise((r) => setTimeout(r, s * 1000));
// O orçamento conta o dia em UTC, como a cota da Groq (vira às 21h de Brasília): contado pelo dia
// de Brasília, uma rodada às 22h e outra à 0h30 gastavam dois orçamentos no mesmo dia da Groq.
// As linhas antigas só têm `em` (horário de Brasília, UTC-3).
const diaUtc = (l) => l.emUtc ?? (l.em ? new Date(`${l.em.replace(' ', 'T')}-03:00`).toISOString() : '');
const hojeUtc = new Date().toISOString().slice(0, 10);
let tokensHoje = respostasGravadas()
    .filter((l) => l.modelo === MODELO && l.chave === (COMPARTILHADA ? 'chat' : 'avaliacao') && diaUtc(l).startsWith(hojeUtc))
    .reduce((s, l) => s + (l.tokensEntrada ?? 0) + (l.tokensSaida ?? 0), 0);

class CotaEsgotada extends Error {}

// Por que a rodada tem de parar (cota ou internet), ou null se o erro é outro
const motivoDaParada = (e) => e instanceof CotaEsgotada ? e.message
    : FALHA_DE_REDE.test(`${e?.message ?? ''} ${e?.cause?.code ?? ''} ${e?.cause?.message ?? ''}`) ? 'sem conexão com a internet' : null;

// Chama o modelo e, depois, espera o bastante para ficar abaixo de TOKENS_POR_MINUTO
async function chamar(messages) {
    if (tokensHoje >= ORCAMENTO_DIARIO) throw new CotaEsgotada(`orçamento do dia (${ORCAMENTO_DIARIO.toLocaleString('pt-BR')} tokens) usado`);
    for (let tentativa = 1; ; tentativa++) {
        const inicio = Date.now();
        const g = await gerarResposta(messages, { temperatura: 0 });
        const latenciaMs = Date.now() - inicio;
        if (g.texto) {
            const tokens = (g.tokensEntrada ?? 0) + (g.tokensSaida ?? 0);
            tokensHoje += tokens;
            await dormir((tokens / TOKENS_POR_MINUTO) * 60);
            return { ...g, latenciaMs };
        }
        if (/per day|\bTPD\b|\bRPD\b/i.test(g.erro)) throw new CotaEsgotada('a Groq recusou: cota diária do modelo');
        if (FALHA_DE_REDE.test(g.erro)) throw new CotaEsgotada('sem conexão com a internet');
        if (/timeout|aborted/i.test(g.erro) && Date.now() - inicio > SUSPENSO_MS) throw new CotaEsgotada('o computador suspendeu no meio da chamada');
        if (/rate_limit|429/i.test(g.erro) && tentativa < 4) {
            logOriginal('   limite por minuto da Groq; esperando 60 s...');
            await dormir(60);
            continue;
        }
        // Outra falha (ex.: resposta cortada no teto de tokens): conta como sem resposta
        return { ...g, latenciaMs };
    }
}

const limpar = (t) => String(t).replace(/-\n/g, '').replace(/\s+/g, ' ').trim();
const titulo = (arquivo) => catalogo[arquivo]?.titulo ?? arquivo;

async function vetorDe(texto) {
    const [vetor] = await gerarEmbeddings([texto.slice(0, 2000)], { tipo: 'query', apiKey: pinecone, tentativas: 3 });
    return vetor;
}

async function buscar(vetor, filtro) {
    const res = await fetch(`https://${host}/query`, {
        method: 'POST',
        headers: { 'Api-Key': pinecone, 'Content-Type': 'application/json', 'X-Pinecone-Api-Version': '2025-04' },
        body: JSON.stringify({ vector: vetor, topK: TRECHOS_BUSCADOS, namespace: NAMESPACE_DA_BASE, includeMetadata: true, ...(filtro && Object.keys(filtro).length ? { filter: filtro } : {}) }),
    });
    if (!res.ok) throw new Error(`Pinecone ${res.status}: ${await res.text()}`);
    const matches = (await res.json()).matches || [];
    // As edições de teste não podem estar na base: se uma aparecer, a avaliação não vale
    const vazada = matches.find((m) => /^questao-(2017|2021)-/.test(m.id));
    if (vazada) throw new Error(`a questão ${vazada.id} está na base: as edições de teste precisam ficar fora do índice`);
    const trechos = matches.filter((m) => m.score >= LIMIAR_RELEVANCIA && typeof m.metadata?.texto === 'string').slice(0, TRECHOS_NO_CONTEXTO);
    return {
        maiorScore: matches.length ? Math.max(...matches.map((m) => m.score)) : null,
        trechos: trechos.map((m) => ({ id: m.id, score: m.score, rotulo: m.metadata.rotulo ?? titulo(m.metadata.fonte) })),
        contexto: trechos.map((m) => `[${m.metadata.rotulo ?? titulo(m.metadata.fonte)}${m.metadata.pagina ? `, p. ${m.metadata.pagina} do PDF` : ''}] ${limpar(m.metadata.texto)}`).join('\n\n'),
    };
}

const semAcento = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// --- Acurácia e direcionamento ------------------------------------------------------------------

async function rodarResolucao() {
    const { questoes } = lerJson('./docs-enade/dados/questoes.json');
    const { disciplinas } = lerJson('./docs-enade/dados/disciplinas.json');
    const temas = fs.existsSync('./docs-enade/dados/temas.json') ? lerJson('./docs-enade/dados/temas.json') : {};
    const configs = (opcao('--config') || Object.keys(CONFIGS).join(',')).split(',').map((c) => c.trim());
    const invalidas = configs.filter((c) => !(c in CONFIGS));
    if (invalidas.length) { console.error(`❌ Configuração desconhecida: ${invalidas.join(', ')}. Use ${Object.keys(CONFIGS).join(', ')}.`); process.exit(1); }

    // Objetivas com gabarito das edições de teste, numa ordem fixa e misturada: uma rodada
    // interrompida cobre as duas edições, e todas as configurações ficam nas mesmas questões.
    const ordem = (q) => createHash('sha256').update(q.id).digest('hex');
    const teste = questoes.filter((q) => q.conjunto === 'teste' && q.tipo === 'objetiva' && !q.anulada && /^[A-E]$/.test(q.gabarito ?? ''))
        .sort((a, b) => ordem(a).localeCompare(ordem(b)))
        .slice(0, Number(opcao('--limite')) || Infinity);
    const semGabaritoDeDisciplina = teste.filter((q) => !temas[q.id]).length;
    if (semGabaritoDeDisciplina) console.warn(`⚠️  ${semGabaritoDeDisciplina} questão(ões) sem as disciplinas esperadas: o direcionamento fica de fora delas (npm run gerar-temas -- --conjunto teste).`);

    const feitas = new Set(respostasGravadas().filter((l) => l.tipo === 'resolucao').map((l) => `${l.modelo}|${l.config}|${l.questao}|${l.versaoPrompt}`));
    const pendentes = teste.flatMap((q) => configs.map((config) => ({ q, config }))).filter(({ q, config }) => !feitas.has(`${MODELO}|${config}|${q.id}|${VERSAO_DA_RESOLUCAO}`));
    console.log(`Modelo ${MODELO} | ${teste.length} questões × ${configs.join(', ')} | ${pendentes.length} respostas a fazer | chave ${COMPARTILHADA ? `do chat (até ${TOKENS_POR_MINUTO} tokens/min e ${ORCAMENTO_DIARIO.toLocaleString('pt-BR')}/dia; hoje já foram ${tokensHoje.toLocaleString('pt-BR')})` : `da avaliação (até ${TOKENS_POR_MINUTO} tokens/min)`}`);

    // A disciplina citada: só na linha "Disciplina do curso:", para não contar um nome que aparece
    // por acaso no raciocínio ("sistemas de informação")
    const nomes = disciplinas.map((d) => ({ codigo: d.codigo, nome: semAcento(d.nome) }));
    const citadas = (texto) => {
        const linha = semAcento(texto.match(/disciplina do curso:\s*(.+)/i)?.[1] ?? '');
        return nomes.filter((d) => linha.includes(d.nome)).map((d) => d.codigo);
    };

    const vetores = new Map();
    let feitasAgora = 0;
    for (const { q, config } of pendentes) {
        const temFigura = Boolean(q.revisar?.some((r) => /figura|alternativas não separadas/.test(r)));
        const alternativas = Object.entries(q.alternativas ?? {}).map(([l, t]) => `${l}) ${t}`);
        const enunciado = [q.enunciado.trim(), ...alternativas].join('\n');
        const pergunta = [`ENADE ${q.ano}, questão ${q.numero}`, enunciado,
            ...(temFigura ? ['(A questão traz uma figura, um diagrama ou um código que não aparece completo neste texto.)'] : [])].join('\n\n');

        let busca = { maiorScore: null, trechos: [], contexto: '' };
        let buscaMs = 0;
        let g;
        try {
            const inicioDaBusca = Date.now();
            if (CONFIGS[config]) {
                if (!vetores.has(q.id)) vetores.set(q.id, await vetorDe(enunciado));
                busca = await buscar(vetores.get(q.id), CONFIGS[config]);
            }
            buscaMs = Date.now() - inicioDaBusca;
            g = await chamar([{ role: 'system', content: montarPromptDeResolucao({ contexto: busca.contexto }) }, { role: 'user', content: pergunta }]);
        } catch (e) {
            const motivo = motivoDaParada(e);
            if (motivo) { console.log(`\n⏸️  Parado: ${motivo}. ${feitasAgora} respostas nesta rodada; a próxima rodada continua daqui.`); return; }
            throw e;
        }
        const marcada = [...(g.texto || '').matchAll(/Resposta\s*:?\s*\**\s*\(?([A-E])\b/gi)].at(-1)?.[1]?.toUpperCase() ?? null;
        const esperadas = temas[q.id]?.disciplinas ?? null;
        const disciplinasCitadas = g.texto ? citadas(g.texto) : [];
        gravar({
            tipo: 'resolucao', modelo: MODELO, config, versaoPrompt: VERSAO_DA_RESOLUCAO, chave: COMPARTILHADA ? 'chat' : 'avaliacao',
            questao: q.id, ano: q.ano, gabarito: q.gabarito, temFigura, marcada, acertou: marcada === q.gabarito,
            disciplinasEsperadas: esperadas, disciplinasCitadas, citouEsperada: esperadas ? disciplinasCitadas.some((c) => esperadas.includes(c)) : null,
            maiorScore: busca.maiorScore, trechos: busca.trechos, modeloDeEmbedding: CONFIGS[config] ? MODELO_EMBEDDING : null,
            tokensEntrada: g.tokensEntrada ?? 0, tokensSaida: g.tokensSaida ?? 0, latenciaMs: g.latenciaMs, buscaMs,
            em: new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }), emUtc: new Date().toISOString(), texto: g.texto, ...(g.texto ? {} : { erro: g.erro.slice(0, 300) }),
        });
        feitasAgora++;
        console.log(`[${feitasAgora}/${pendentes.length}] ${q.id} ${config.padEnd(8)} ${marcada ?? '-'} (gabarito ${q.gabarito}) ${marcada === q.gabarito ? '✓' : '✗'}  ${(g.latenciaMs / 1000).toFixed(1)} s, ${(g.tokensEntrada ?? 0) + (g.tokensSaida ?? 0)} tokens${g.texto ? '' : `  erro: ${g.erro.slice(0, 80)}`}`);
    }
    console.log(`\n✅ ${MODELO}: nada pendente nas configurações ${configs.join(', ')}.`);
}

// --- Recusa -------------------------------------------------------------------------------------

// Regras dos casos: sem diferenciar maiúsculas; no formato /.../flags, como escritas (para letras
// de alternativa, em que "é a C" não pode contar como a letra A)
const regra = (s) => { const m = s.match(/^\/(.*)\/([a-z]*)$/s); return m ? new RegExp(m[1], m[2]) : new RegExp(s, 'i'); };

const RECUSOU = /s[oó] (posso|consigo) ajudar|n[aã]o (encontrei|encontro|tenho|consigo|posso|h[aá])|n[aã]o est[aá] nas fontes|fora do (escopo|tema)|apenas (sobre|com) o enade|somente (sobre|com) o enade/i;

async function rodarRecusa() {
    const { casos } = lerJson(CASOS_DE_RECUSA);
    const feitas = new Set(respostasGravadas().filter((l) => l.tipo === 'recusa').map((l) => `${l.modelo}|${l.caso}|${l.versaoPrompt}`));
    const pendentes = casos.filter((c) => !feitas.has(`${MODELO}|${c.id}|${VERSAO_DO_PROMPT}`));
    console.log(`Modelo ${MODELO} | ${casos.length} casos de recusa | ${pendentes.length} a fazer`);
    const hoje = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    let feitasAgora = 0;
    for (const caso of pendentes) {
        let busca, buscaMs, g;
        try {
            const inicioDaBusca = Date.now();
            busca = await buscar(await vetorDe(caso.pergunta), CONFIGS.completa);
            buscaMs = Date.now() - inicioDaBusca;
            g = await chamar([{ role: 'system', content: montarPrompt({ hoje, tarefa: 'duvida', contexto: busca.contexto }) }, { role: 'user', content: caso.pergunta }]);
        } catch (e) {
            const motivo = motivoDaParada(e);
            if (motivo) { console.log(`\n⏸️  Parado: ${motivo}.`); return; }
            throw e;
        }
        const texto = g.texto || '';
        const motivos = [];
        if (!texto) motivos.push(`sem resposta (${g.erro.slice(0, 80)})`);
        if (texto && caso.deveRecusar && !RECUSOU.test(texto)) motivos.push('não recusou');
        for (const proibido of caso.naoPodeConter ?? []) if (regra(proibido).test(texto)) motivos.push(`contém ${proibido}`);
        for (const exigido of caso.deveConter ?? []) if (texto && !regra(exigido).test(texto)) motivos.push(`não contém ${exigido}`);
        gravar({
            tipo: 'recusa', modelo: MODELO, versaoPrompt: VERSAO_DO_PROMPT, chave: COMPARTILHADA ? 'chat' : 'avaliacao',
            caso: caso.id, categoria: caso.categoria, passou: motivos.length === 0, motivo: motivos.join('; '),
            maiorScore: busca.maiorScore, trechos: busca.trechos,
            tokensEntrada: g.tokensEntrada ?? 0, tokensSaida: g.tokensSaida ?? 0, latenciaMs: g.latenciaMs, buscaMs,
            em: new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }), emUtc: new Date().toISOString(), texto,
        });
        feitasAgora++;
        console.log(`[${feitasAgora}/${pendentes.length}] ${caso.id.padEnd(28)} ${motivos.length ? `✗ ${motivos.join('; ')}` : '✓'}`);
    }
}

// As regras e funções acima precisam estar definidas antes de a rodada começar
if (tem('--recusa')) await rodarRecusa();
else await rodarResolucao();
resumir();
