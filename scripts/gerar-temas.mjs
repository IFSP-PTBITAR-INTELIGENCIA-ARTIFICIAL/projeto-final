// Resume o tema de cada questão das edições do índice, para a busca encontrar a questão pelo
// assunto. Sem isso, uma questão cujo texto é quase todo figura ou código não aparece: a de
// terceira forma normal de 2011 é, no texto extraído, uma lista de nomes de entidades e colunas,
// e a palavra "normalização" nem aparece nela.
//
//   npm run gerar-temas
//   npm run gerar-temas -- --modelo openai/gpt-oss-20b
//   npm run gerar-temas -- --limite 8     → só 8 questões, para conferir antes de rodar tudo
//   npm run gerar-temas -- --conjunto teste → as questões de 2017 e 2021, que ficam fora da base:
//     as disciplinas delas são o rascunho do gabarito do direcionamento ao curso na avaliação
//     (npm run avaliar), que o grupo revisa. A ingestão só lê os temas do conjunto indice.
//
// Para cada questão, um modelo da Groq escreve o tema (uma frase, sem resolver a questão), as
// palavras-chave que um estudante usaria para buscar o assunto e as disciplinas do PPC que tratam
// dele. O resultado fica em docs-enade/dados/temas.json, fora do git como os outros dados, e a
// ingestão (npm run ingerir) o põe no começo de cada trecho de questão.
//
// O tema não é seguro para mostrar antes da resposta: numa questão "que conceito é esse?", o
// conceito é o assunto e aparece nele, mesmo com as instruções pedindo para não resolver. No
// índice isso não importa, porque o trecho já traz o gabarito.
//
// Rodar de novo só gera o que falta: questões novas ou com o texto mudado (pelo resumo do texto,
// guardado junto). Para refazer uma, apague a entrada dela no arquivo.
//
// Usa a cota gratuita da Groq, a mesma do chat no ar. Para não tirar a vez dos estudantes, o
// script espera quando o saldo do minuto fica abaixo de uma reserva (RESERVA_DE_TOKENS).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local', quiet: true });

const args = process.argv.slice(2);
const opcao = (nome) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : undefined; };
const MODELO = opcao('--modelo') || 'openai/gpt-oss-120b';
const PASTA = './docs-enade/dados';
const SAIDA = path.join(PASTA, 'temas.json');
const QUESTOES_POR_PEDIDO = 4;
// Tokens por minuto deixados para o chat no ar (o limite gratuito é 8.000 por modelo)
const RESERVA_DE_TOKENS = 2_000;

const chave = process.env.GROQ_API_KEY;
if (!chave) {
    console.error('❌ GROQ_API_KEY é obrigatória no .env.local');
    process.exit(1);
}

const lerJson = (nome) => JSON.parse(fs.readFileSync(path.join(PASTA, nome), 'utf-8'));
const { questoes } = lerJson('questoes.json');
const { disciplinas } = lerJson('disciplinas.json');
const CODIGOS = new Set(disciplinas.map((d) => d.codigo));
const temas = fs.existsSync(SAIDA) ? JSON.parse(fs.readFileSync(SAIDA, 'utf-8')) : {};

// O que o modelo lê de cada questão: enunciado e alternativas, sem o gabarito (o tema não deve
// trazer a resposta).
const textoDaQuestao = (q) => [
    q.enunciado.trim(),
    ...(q.alternativas ? Object.entries(q.alternativas).map(([l, t]) => `${l}) ${t}`) : []),
].join('\n');
const resumo = (q) => createHash('sha256').update(textoDaQuestao(q)).digest('hex').slice(0, 16);

const CONJUNTO = opcao('--conjunto') || 'indice';
const doConjunto = questoes.filter((q) => q.conjunto === CONJUNTO);

// --limite N: só as N primeiras pendentes, para conferir a qualidade antes de rodar tudo
const pendentes = doConjunto.filter((q) => temas[q.id]?.resumoDoTexto !== resumo(q))
    .slice(0, Number(opcao('--limite')) || Infinity);
console.log(`${doConjunto.length} questões do conjunto ${CONJUNTO}; ${pendentes.length} sem tema. Modelo: ${MODELO}.`);
if (!pendentes.length) process.exit(0);

const INSTRUCOES = `Você classifica questões do ENADE de Tecnologia em Análise e Desenvolvimento de Sistemas (ADS) para um índice de busca de um assistente de estudos.

Para cada questão, escreva:
- "tema": uma frase de até 25 palavras com o assunto que a questão cobra (por exemplo, "Normalização de banco de dados: aplicar a terceira forma normal a um modelo entidade-relacionamento"). Não resolva a questão: não diga qual alternativa é a correta nem cite, no tema ou nas palavras-chave, o conteúdo de uma alternativa que seria a resposta (numa questão que pede para identificar uma obra, o tema é "identificar uma obra expressionista", sem o nome da obra).
- "palavrasChave": de 5 a 10 termos em português que um estudante usaria para buscar esse assunto, com siglas e sinônimos (por exemplo, "3FN", "formas normais").
- "disciplinas": até 3 códigos da lista abaixo cujas disciplinas ensinam o assunto, do mais ao menos ligado. Lista vazia se nenhuma ensina (comum nas questões de formação geral, sobre atualidades e cidadania).

Disciplinas do curso (código: nome, semestre):
${disciplinas.map((d) => `${d.codigo}: ${d.nome}, ${d.semestre}º semestre`).join('\n')}

Responda só com JSON, no formato {"questoes": [{"id": "...", "tema": "...", "palavrasChave": ["..."], "disciplinas": ["..."]}]}, uma entrada para cada questão recebida, com o mesmo id.`;

async function pedir(lote) {
    const conteudo = lote.map((q) => `### id: ${q.id} (${q.componente === 'geral' ? 'formação geral' : 'componente específico'}, ${q.tipo})\n${textoDaQuestao(q)}`).join('\n\n');
    for (let t = 1; ; t++) {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(120_000),
            body: JSON.stringify({
                model: MODELO,
                temperature: 0,
                reasoning_effort: 'low',
                response_format: { type: 'json_object' },
                messages: [{ role: 'system', content: INSTRUCOES }, { role: 'user', content: conteudo }],
            }),
        });
        if (res.ok) {
            await esperarSaldo(res.headers);
            const json = await res.json();
            return { itens: JSON.parse(json.choices[0].message.content).questoes ?? [], tokens: json.usage?.total_tokens ?? 0 };
        }
        const erro = `Groq ${res.status}: ${(await res.text()).slice(0, 300)}`;
        if (t >= 6 || (res.status !== 429 && res.status < 500)) throw new Error(erro);
        const espera = segundos(res.headers.get('retry-after')) ?? 10 * t;
        console.log(`   limite da Groq; esperando ${Math.ceil(espera)} s...`);
        await dormir(espera);
    }
}

// Espera o saldo do minuto voltar acima da reserva. A Groq informa o saldo e quando ele renova.
async function esperarSaldo(cabecalhos) {
    const restam = Number(cabecalhos.get('x-ratelimit-remaining-tokens'));
    if (!Number.isFinite(restam) || restam > RESERVA_DE_TOKENS + 3_000) return;
    const espera = segundos(cabecalhos.get('x-ratelimit-reset-tokens')) ?? 30;
    console.log(`   saldo do minuto em ${restam} tokens; esperando ${Math.ceil(espera)} s para deixar a reserva do chat...`);
    await dormir(espera + 1);
}

// "7.66s", "1m2.5s", "2m" → segundos
function segundos(valor) {
    if (!valor) return null;
    const m = String(valor).match(/^(?:(\d+)m)?(?:([\d.]+)s)?$/);
    if (!m) return Number(valor) || null;
    return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
}
const dormir = (s) => new Promise((r) => setTimeout(r, s * 1000));

const avisos = [];
let tokens = 0;
for (let i = 0; i < pendentes.length; i += QUESTOES_POR_PEDIDO) {
    const lote = pendentes.slice(i, i + QUESTOES_POR_PEDIDO);
    console.log(`[${i + lote.length}/${pendentes.length}] ${lote.map((q) => q.id).join(', ')}`);
    let resposta;
    try {
        resposta = await pedir(lote);
    } catch (e) {
        console.error(`❌ ${e.message}\nO que já saiu foi gravado; rode de novo para continuar.`);
        break;
    }
    tokens += resposta.tokens;
    for (const q of lote) {
        const item = resposta.itens.find((x) => x.id === q.id);
        if (!item?.tema) {
            avisos.push(`${q.id}: o modelo não devolveu o tema (fica para a próxima rodada)`);
            continue;
        }
        const invalidas = (item.disciplinas ?? []).filter((c) => !CODIGOS.has(c));
        if (invalidas.length) avisos.push(`${q.id}: códigos de disciplina que não existem, descartados: ${invalidas.join(', ')}`);
        if (/alternativa [A-E]\b|\bcorreta é\b|\bresposta (correta )?é\b/i.test(item.tema)) avisos.push(`${q.id}: o tema parece trazer a resposta; confira: "${item.tema}"`);
        temas[q.id] = {
            tema: String(item.tema).trim(),
            palavrasChave: (item.palavrasChave ?? []).map(String).slice(0, 10),
            disciplinas: (item.disciplinas ?? []).filter((c) => CODIGOS.has(c)).slice(0, 3),
            modelo: MODELO,
            resumoDoTexto: resumo(q),
        };
    }
    // Grava a cada pedido: se a cota acabar no meio, o que já saiu não se perde
    fs.writeFileSync(SAIDA, JSON.stringify(temas, null, 2) + '\n');
}

const faltam = doConjunto.filter((q) => temas[q.id]?.resumoDoTexto !== resumo(q)).length;
console.log(`\n${SAIDA}: ${Object.keys(temas).length} temas; ${faltam} faltando. Tokens usados: ${tokens}.`);
if (avisos.length) {
    console.log(`\nPara conferir (${avisos.length}):`);
    for (const a of avisos) console.log(`  ${a}`);
}
console.log(CONJUNTO === 'indice'
    ? 'Depois, grave a base de novo: npm run ingerir -- --gravar'
    : 'Estes temas ficam fora da base (a ingestão só lê os do índice). Revise as disciplinas: são as esperadas na avaliação (npm run avaliar).');
