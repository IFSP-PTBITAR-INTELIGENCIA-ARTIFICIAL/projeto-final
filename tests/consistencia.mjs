// Consistência da busca diante de perguntas reformuladas: a mesma dúvida, escrita de três jeitos
// (formal, informal e só palavras-chave), traz os mesmos trechos para a IA?
//
//   npm run consistencia
//
// Mede só a busca, como no modo "tirar dúvida" do chat (6 trechos buscados em toda a base, ficam
// até 4 acima do limiar): usa o Pinecone e não gasta a cota da Groq. Se a busca muda, a resposta
// muda junto, porque a IA só pode afirmar o que vem dos trechos; a recíproca não vale (com os
// mesmos trechos, a resposta ainda pode variar), o que fica como limitação no relatório.
//
// Os casos ficam em tests/avaliacao/casos-consistencia.json, e o resultado, em
// docs/resultados/consistencia.md (no git: traz só ids e rótulos dos trechos, sem texto das provas).
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { LIMIAR_RELEVANCIA, MODELO_EMBEDDING, NAMESPACE_DA_BASE, gerarEmbeddings } from '../src/lib/embeddings.mjs';
dotenv.config({ path: '.env.local', quiet: true });

// Como no chat (src/lib/modos.ts)
const TRECHOS_BUSCADOS = 6;
const TRECHOS_NO_CONTEXTO = 4;
const SAIDA = './docs/resultados/consistencia.md';

const host = process.env.PINECONE_INDEX_HOST?.replace(/^https?:\/\//, '');
const chave = process.env.PINECONE_API_KEY;
if (!host || !chave) {
    console.error('❌ PINECONE_INDEX_HOST e PINECONE_API_KEY são obrigatórios no .env.local');
    process.exit(1);
}

const { tipos, casos } = JSON.parse(fs.readFileSync(new URL('./avaliacao/casos-consistencia.json', import.meta.url), 'utf-8'));

async function buscar(vetor) {
    const res = await fetch(`https://${host}/query`, {
        method: 'POST',
        headers: { 'Api-Key': chave, 'Content-Type': 'application/json', 'X-Pinecone-Api-Version': '2025-04' },
        body: JSON.stringify({ vector: vetor, topK: TRECHOS_BUSCADOS, namespace: NAMESPACE_DA_BASE, includeMetadata: true }),
    });
    if (!res.ok) throw new Error(`Pinecone ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return ((await res.json()).matches || [])
        .filter((m) => m.score >= LIMIAR_RELEVANCIA)
        .slice(0, TRECHOS_NO_CONTEXTO)
        .map((m) => ({ id: m.id, score: m.score, fonte: m.metadata?.fonte, rotulo: m.metadata?.rotulo ?? m.metadata?.fonte }));
}

// Semelhança entre dois conjuntos de trechos: |A ∩ B| / |A ∪ B| (dois conjuntos vazios são iguais)
function jaccard(a, b) {
    const A = new Set(a), B = new Set(b);
    const uniao = new Set([...A, ...B]).size;
    return uniao ? [...A].filter((x) => B.has(x)).length / uniao : 1;
}

function acertou(caso, usados) {
    if (caso.foraDoTema) return usados.length === 0;
    if (caso.aceitos) return usados.some((t) => caso.aceitos.includes(t.id));
    return Boolean(usados[0] && caso.fontes.includes(usados[0].fonte));
}

const resultados = [];
for (const caso of casos) {
    let usadosPorFormulacao;
    try {
        const vetores = await gerarEmbeddings(caso.perguntas, { tipo: 'query', apiKey: chave, tentativas: 3 });
        usadosPorFormulacao = [];
        for (const v of vetores) usadosPorFormulacao.push(await buscar(v));
    } catch (e) {
        console.error(`❌ Não foi possível consultar (${caso.id}): ${e.message.slice(0, 200)}`);
        process.exit(2);
    }
    const ids = usadosPorFormulacao.map((u) => u.map((t) => t.id));
    const pares = [[0, 1], [0, 2], [1, 2]];
    resultados.push({
        caso,
        usados: usadosPorFormulacao,
        acertos: usadosPorFormulacao.map((u) => acertou(caso, u)),
        mesmoPrimeiro: new Set(ids.map((x) => x[0] ?? '(nenhum)')).size === 1,
        jaccard: pares.reduce((s, [i, j]) => s + jaccard(ids[i], ids[j]), 0) / pares.length,
    });
    process.stdout.write('.');
}
console.log();

const n = resultados.length;
const pct = (x, total = n) => `${x}/${total} (${((100 * x) / total).toFixed(0)}%)`;
const todasAcertam = resultados.filter((r) => r.acertos.every(Boolean)).length;
const nenhuma = resultados.filter((r) => r.acertos.every((a) => !a)).length;
const mesmoPrimeiro = resultados.filter((r) => r.mesmoPrimeiro).length;
const jaccardMedio = resultados.reduce((s, r) => s + r.jaccard, 0) / n;

const partes = [
    '# Consistência da busca com perguntas reformuladas',
    '',
    `Gerado por \`npm run consistencia\` em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}. ${n} dúvidas, cada uma escrita de três jeitos (${tipos.join(', ')}), em \`tests/avaliacao/casos-consistencia.json\`. Busca como no modo "tirar dúvida": ${TRECHOS_BUSCADOS} trechos buscados em toda a base, ficam até ${TRECHOS_NO_CONTEXTO} com score de pelo menos ${LIMIAR_RELEVANCIA} (${MODELO_EMBEDDING}).`,
    '',
    'Acerto: um trecho que responde à dúvida está entre os usados (nos casos fora do tema, nenhum trecho passa do limiar). Mesmo 1º trecho: as três formulações trazem o mesmo trecho no topo. Sobreposição: média, entre os pares de formulações, de trechos em comum ÷ trechos distintos (1 = os mesmos trechos).',
    '',
    '## Resumo',
    '',
    '| Medida | Resultado |',
    '|---|---|',
    ...tipos.map((t, i) => `| Acerto na formulação ${t} | ${pct(resultados.filter((r) => r.acertos[i]).length)} |`),
    `| Acertam nas três formulações | ${pct(todasAcertam)} |`,
    `| Resultado igual nas três (acertam ou erram juntas) | ${pct(todasAcertam + nenhuma)} |`,
    `| Mesmo 1º trecho nas três | ${pct(mesmoPrimeiro)} |`,
    `| Sobreposição média dos trechos usados | ${jaccardMedio.toFixed(2).replace('.', ',')} |`,
    '',
    '## Por dúvida',
    '',
    `| Dúvida | ${tipos.join(' | ')} | Mesmo 1º trecho | Sobreposição |`,
    `|---|${tipos.map(() => '---').join('|')}|---|---|`,
    ...resultados.map((r) => `| ${r.caso.id} | ${r.acertos.map((a) => (a ? '✓' : '✗')).join(' | ')} | ${r.mesmoPrimeiro ? 'sim' : 'não'} | ${r.jaccard.toFixed(2).replace('.', ',')} |`),
    '',
    '## Trechos de cada formulação',
];
for (const r of resultados) {
    partes.push('', `### ${r.caso.id}`, '', `Esperado: ${r.caso.foraDoTema ? 'nenhum trecho acima do limiar' : r.caso.aceitos ? r.caso.aceitos.join(', ') : `1º trecho de ${r.caso.fontes.join(' ou ')}`}`, '');
    r.caso.perguntas.forEach((p, i) => {
        const usados = r.usados[i].map((t) => `${t.rotulo} (${t.score.toFixed(2)})`).join('; ') || '(nenhum acima do limiar)';
        partes.push(`- ${r.acertos[i] ? '✓' : '✗'} **${tipos[i]}:** "${p}" → ${usados}`);
    });
}

fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, partes.join('\n') + '\n');
console.log(partes.slice(0, partes.indexOf('## Trechos de cada formulação')).join('\n'));
console.log(`Detalhes em ${SAIDA}.`);
