import dotenv from 'dotenv';
import { LIMIAR_RELEVANCIA, NAMESPACE_DA_BASE, gerarEmbeddings } from '../src/lib/embeddings.mjs';
dotenv.config({ path: '.env.local' });

// Aceita mais de um PDF esperado: quando a base tem documentos irmãos, como as
// partes 1 e 2 de uma mesma publicação, exigir um único arquivo reprova um
// resultado que está correto.
const [pergunta, ...pdfsEsperados] = process.argv.slice(2);
const TOP_K = 3;
const MIN_SCORE = LIMIAR_RELEVANCIA;

if (!pergunta) {
    console.error('Uso: node scripts/verify-ingest.mjs "<pergunta>" [pdf-esperado.pdf ...]');
    process.exit(1);
}

const host = process.env.PINECONE_INDEX_HOST?.replace(/^https?:\/\//, '');
const pineconeApiKey = process.env.PINECONE_API_KEY;
const namespace = NAMESPACE_DA_BASE;

if (!host || !pineconeApiKey) {
    console.error('❌ PINECONE_INDEX_HOST e PINECONE_API_KEY são obrigatórios no .env.local');
    process.exit(1);
}

const [vector] = await gerarEmbeddings([pergunta], { tipo: 'query', apiKey: pineconeApiKey, tentativas: 3 });

const qRes = await fetch(`https://${host}/query`, {
    method: 'POST',
    headers: {
        'Api-Key': pineconeApiKey,
        'Content-Type': 'application/json',
        'X-Pinecone-Api-Version': '2025-04',
    },
    body: JSON.stringify({ vector, topK: TOP_K, includeMetadata: true, namespace }),
});

if (!qRes.ok) {
    console.error(`❌ Pinecone HTTP ${qRes.status}: ${await qRes.text()}`);
    process.exit(1);
}

const matches = (await qRes.json()).matches || [];

console.log(`\n❓ Pergunta: "${pergunta}"`);
if (pdfsEsperados.length) console.log(`🎯 Esperado: ${pdfsEsperados.join(' ou ')}`);
console.log(`📐 Limiar de score: ${MIN_SCORE}\n`);

if (matches.length === 0) {
    console.log('❌ Nenhum resultado retornado. O namespace está vazio ou a pergunta não casou com nada.');
    process.exit(1);
}

let acimaDoLimiar = 0;
let doPdfEsperado = 0;

matches.forEach((m, i) => {
    const fonte = m.metadata?.fonte ?? '(sem fonte)';
    const texto = String(m.metadata?.texto ?? '');
    const pagina = typeof m.metadata?.pagina === 'number' ? `p. ${m.metadata.pagina}` : 'sem página';
    const okScore = m.score >= MIN_SCORE;
    const okFonte = pdfsEsperados.length === 0 || pdfsEsperados.includes(fonte);

    if (okScore) acimaDoLimiar++;
    if (okFonte) doPdfEsperado++;

    const rotulo = m.metadata?.rotulo ? `${m.metadata.rotulo} — ` : '';
    console.log(`${i + 1}. [${okScore && okFonte ? '✅' : '⚠️ '}] score ${m.score.toFixed(4)} — ${rotulo}${fonte} (${pagina})`);
    console.log(`   "${texto.slice(0, 160).replace(/\s+/g, ' ')}..."\n`);
});

console.log(`Resumo: ${acimaDoLimiar}/${matches.length} acima de ${MIN_SCORE}` +
    (pdfsEsperados.length ? ` | ${doPdfEsperado}/${matches.length} vindos de ${pdfsEsperados.join(' ou ')}` : ''));

const aprovado = acimaDoLimiar === TOP_K && (pdfsEsperados.length === 0 || doPdfEsperado === TOP_K);
console.log(aprovado ? '\n✅ APROVADO' : '\n❌ REPROVADO — revisar este PDF');
process.exit(aprovado ? 0 : 1);
