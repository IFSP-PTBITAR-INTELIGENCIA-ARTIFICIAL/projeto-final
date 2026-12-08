import fs from 'node:fs';
import { LIMIAR_RELEVANCIA, MODELO_EMBEDDING, NAMESPACE_DA_BASE, gerarEmbeddings } from '../src/lib/embeddings.mjs';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const ARQUIVO_CASOS = new URL('./casos-verificacao.json', import.meta.url);
// O limiar vem do modelo de embedding (src/lib/embeddings.mjs): a escala muda de um modelo para outro.
const limiarScore = LIMIAR_RELEVANCIA;
const { topK, casos } = JSON.parse(fs.readFileSync(ARQUIVO_CASOS, 'utf-8'));
if (!casos.length) {
    console.log('Nenhum caso em tests/casos-verificacao.json ainda. Acrescente casos depois de ingerir as provas e o PPC.');
    process.exit(0);
}

const host = process.env.PINECONE_INDEX_HOST?.replace(/^https?:\/\//, '');
const pineconeApiKey = process.env.PINECONE_API_KEY;
// --namespace outro: confere uma base de teste (por exemplo, gravada com ingerir-base --namespace)
// nos mesmos casos, para comparar com a base em uso antes de trocar NAMESPACE_DA_BASE.
const iNamespace = process.argv.indexOf('--namespace');
const namespace = iNamespace >= 0 ? process.argv[iNamespace + 1] : NAMESPACE_DA_BASE;
console.log(`Namespace: ${namespace}${namespace === NAMESPACE_DA_BASE ? ' (a base que o chat usa)' : ' (teste)'}`);

if (!host || !pineconeApiKey) {
    console.error('❌ PINECONE_INDEX_HOST e PINECONE_API_KEY são obrigatórios no .env.local');
    process.exit(1);
}

async function buscar(pergunta) {
    const [vector] = await gerarEmbeddings([pergunta], { tipo: 'query', apiKey: pineconeApiKey, tentativas: 3 });

    const resp = await fetch(`https://${host}/query`, {
        method: 'POST',
        headers: {
            'Api-Key': pineconeApiKey,
            'Content-Type': 'application/json',
            'X-Pinecone-Api-Version': '2025-04',
        },
        body: JSON.stringify({ vector, topK, includeMetadata: true, namespace }),
    });
    if (!resp.ok) throw new Error(`Pinecone HTTP ${resp.status}: ${await resp.text()}`);
    return (await resp.json()).matches || [];
}

const resultados = [];
let passaram = 0;
let falharam = 0;
let conhecidas = 0;

for (const caso of casos) {
    let matches;
    try {
        matches = await buscar(caso.pergunta);
    } catch (e) {
        console.error(`\n❌ Não foi possível consultar: ${e.message.slice(0, 200)}`);
        if (/429/.test(e.message)) {
            console.error('   Limite por minuto do Pinecone Inference. Rode novamente em 1 minuto.');
        }
        process.exit(2);
    }

    const melhor = matches.length ? Math.max(...matches.map((m) => m.score)) : 0;
    // Caso fora do tema: nenhum trecho pode passar do limiar (a IA deve dizer que não tem base).
    // Os outros: os topK trechos acima do limiar e todos das fontes esperadas.
    const fontesAceitas = caso.fontesAceitas ?? [];
    const noAlvo = caso.foraDoTema
        ? matches.filter((m) => m.score < limiarScore).length
        : caso.trechoEsperado
            ? matches.filter((m) => m.id === caso.trechoEsperado).length
            : matches.filter((m) => fontesAceitas.includes(String(m.metadata?.fonte))).length;
    const acimaDoLimiar = matches.filter((m) => m.score >= limiarScore).length;
    // trechoEsperado: a pergunta tem uma resposta específica na base, e basta o trecho dela (o id
    // gravado pela ingestão) estar entre os topK, acima do limiar. Os outros resultados não contam:
    // abaixo do limiar o chat já os descarta, e acima dele podem ser assuntos vizinhos legítimos.
    const ok = caso.foraDoTema
        ? acimaDoLimiar === 0
        : caso.trechoEsperado
            ? matches.some((m) => m.id === caso.trechoEsperado && m.score >= limiarScore)
            : noAlvo === matches.length && acimaDoLimiar === matches.length && matches.length === topK;

    let situacao;
    if (ok) { situacao = 'passou'; passaram++; }
    else if (caso.falhaConhecida) { situacao = 'falha conhecida'; conhecidas++; }
    else { situacao = 'FALHOU'; falharam++; }

    resultados.push({ caso, situacao, melhor, noAlvo, total: matches.length, matches });
}

const esperado = (caso) => (caso.foraDoTema
    ? `fora do tema: tudo abaixo de ${limiarScore}`
    : caso.trechoEsperado
        ? `trecho ${caso.trechoEsperado} acima de ${limiarScore}`
        : caso.fontesAceitas.join(' ou '));

console.log(`\nModelo: ${MODELO_EMBEDDING} | limiar: ${limiarScore} | topK: ${topK} | casos: ${casos.length}\n`);
console.log('situação'.padEnd(17) + 'melhor'.padStart(8) + '  no alvo  ' + 'fonte esperada');
console.log('-'.repeat(96));
for (const r of resultados) {
    console.log(
        r.situacao.padEnd(17) +
        r.melhor.toFixed(4).padStart(8) +
        `   ${r.noAlvo}/${r.total}     ` +
        esperado(r.caso).slice(0, 58)
    );
}
console.log('-'.repeat(96));
console.log(`\npassaram: ${passaram} | falharam: ${falharam} | falhas conhecidas: ${conhecidas}`);

for (const r of resultados.filter((x) => x.situacao !== 'passou')) {
    console.log(`\n• ${r.caso.pergunta}`);
    console.log(`  esperado: ${esperado(r.caso)}`);
    for (const m of r.matches) {
        const certo = r.caso.foraDoTema ? m.score < limiarScore
            : r.caso.trechoEsperado ? m.id === r.caso.trechoEsperado
                : r.caso.fontesAceitas.includes(String(m.metadata?.fonte));
        console.log(`${certo ? '  ok ' : '  !! '}${m.score.toFixed(4)}  ${m.id}  ${m.metadata?.rotulo ?? m.metadata?.fonte}${m.metadata?.pagina ? `  (p. ${m.metadata.pagina})` : ''}`);
    }
    if (r.caso.falhaConhecida) console.log(`  falha conhecida: ${r.caso.falhaConhecida}`);
}

// Falha conhecida não derruba a suíte: ela já está documentada e aguarda ação externa.
process.exit(falharam > 0 ? 1 : 0);
