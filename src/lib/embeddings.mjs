// Embeddings da base (provas do ENADE e PPC), usados pelo chat (src/app/api/llm/route.ts) e pelos
// scripts de ingestão e verificação. Gerados pelo Pinecone Inference, com a mesma
// PINECONE_API_KEY do índice e dentro do plano gratuito do Pinecone.
//
// Vetores de modelos diferentes não se comparam: uma pergunta de um modelo contra trechos de
// outro traz resultados sem sentido, sem dar erro. Por isso o namespace acompanha o modelo
// aqui no código, e não numa variável de ambiente que pode ficar com o valor antigo.
export const MODELO_EMBEDDING = 'llama-text-embed-v2';
export const DIMENSOES = 768;
export const NAMESPACE_DA_BASE = 'enade-llama';

// A escala dos scores muda com o modelo e com a base: meça de novo ao mudar um dos dois
// (tests/verificar-base.mjs). Medido em 04/12/2026, com as provas de 2008, 2011 e 2014, o PPC e a
// portaria indexados (scripts/ingerir-base.mjs): o melhor trecho de 16 perguntas de estudo ficou
// entre 0,27 ("LGPD e proteção de dados") e 0,53 ("questões sobre UML"); o de 6 perguntas fora do
// tema, entre 0,12 e 0,23 ("oi, tudo bem?"). O 0,35 que veio do CultivAI deixava sem base
// perguntas válidas como "chave primária e chave estrangeira" (0,285).
export const LIMIAR_RELEVANCIA = 0.25;
// Faixas do relatório do chat (npm run relatorio-chat), na escala deste modelo: abaixo da
// primeira, a pergunta não tinha base; até a segunda, a base cobria pouco o assunto.
export const FAIXA_FORA_DO_TEMA = 0.25;
export const FAIXA_POUCA_COBERTURA = 0.32;

const LOTE = 90; // o Pinecone aceita até 96 textos por chamada

/**
 * @param {string[]} textos
 * @param {{ tipo: 'query' | 'passage', apiKey: string, tentativas?: number, prazoMs?: number }} opcoes
 *   tipo "query" para a pergunta, "passage" para os trechos da base. prazoMs: quanto esperar
 *   por cada chamada (o chat usa um prazo curto; a ingestão, com lotes de 90 textos, o padrão).
 * @returns {Promise<number[][]>}
 */
export async function gerarEmbeddings(textos, { tipo, apiKey, tentativas = 1, prazoMs = 30_000 }) {
    const vetores = [];
    for (let i = 0; i < textos.length; i += LOTE) {
        const lote = textos.slice(i, i + LOTE);
        for (let t = 1; ; t++) {
            // Sem prazo, um Pinecone travado prendia a pergunta do chat até a Vercel encerrar a
            // função (revisão de engenharia, 03/11/2026).
            let res;
            try {
                res = await fetch('https://api.pinecone.io/embed', {
                    method: 'POST',
                    headers: { 'Api-Key': apiKey, 'Content-Type': 'application/json', 'X-Pinecone-API-Version': '2025-04' },
                    signal: AbortSignal.timeout(prazoMs),
                    body: JSON.stringify({
                        model: MODELO_EMBEDDING,
                        parameters: { input_type: tipo, dimension: DIMENSOES, truncate: 'END' },
                        inputs: lote.map((text) => ({ text })),
                    }),
                });
            } catch (e) {
                if (e?.name !== 'TimeoutError' || t >= tentativas) throw e;
                await new Promise((r) => setTimeout(r, Math.min(60_000, 5_000 * 2 ** (t - 1))));
                continue;
            }
            if (res.ok) {
                const dados = (await res.json()).data ?? [];
                const valores = dados.map((d) => d.values);
                if (valores.length !== lote.length || valores.some((v) => !Array.isArray(v) || v.length !== DIMENSOES)) {
                    throw new Error('Pinecone Inference devolveu vetores inválidos');
                }
                vetores.push(...valores);
                break;
            }
            const erro = `Pinecone Inference ${res.status}: ${(await res.text()).slice(0, 300)}`;
            // 429 = limite por minuto do plano gratuito: espera e tenta de novo
            if (t >= tentativas || (res.status !== 429 && res.status < 500)) throw new Error(erro);
            await new Promise((r) => setTimeout(r, Math.min(60_000, 5_000 * 2 ** (t - 1))));
        }
    }
    return vetores;
}
