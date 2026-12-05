// Acesso à base do chat no Pinecone (namespace NAMESPACE_DA_BASE; montada por
// scripts/ingerir-base.mjs): busca por assunto, leitura de trechos pelo id e sorteio.
import { DIMENSOES, LIMIAR_RELEVANCIA, NAMESPACE_DA_BASE, gerarEmbeddings } from '@/lib/embeddings.mjs';

export type ConfigDaBase = { pinecone: string; host: string };

// rotulo: de onde o trecho veio, gravado na ingestão ("ENADE 2014, questão 12"). Vai para a IA,
// que o usa para citar a fonte. metadata: o resto do que a ingestão gravou (gabarito, enunciado...).
export type Trecho = { id: string; texto: string; fonte: string; pagina?: number; rotulo?: string; score?: number; metadata: Record<string, unknown> };

// Filtro do Pinecone (ex.: { tipo: { $eq: 'questao' } })
export type Filtro = Record<string, unknown>;

// Cada etapa da busca (embedding da pergunta e consulta ao índice). Normalmente leva menos de
// 1 s; passado o prazo, a resposta sai sem a base, com o aviso na tela.
const PRAZO_DA_BUSCA_MS = 8_000;

// 429 do Pinecone Inference: a cota mensal gratuita acabou, ou muitas buscas no mesmo minuto.
// Qualquer outro erro: busca fora do ar.
export type FalhaDaBusca = 'cota' | 'limite' | 'erro';
export function motivoDaFalha(erro: unknown): FalhaDaBusca {
    const mensagem = erro instanceof Error ? erro.message : String(erro);
    if (!/\b429\b/.test(mensagem)) return 'erro';
    return /month|monthly|quota|mensal|RESOURCE_EXHAUSTED/i.test(mensagem) ? 'cota' : 'limite';
}

// Junta palavras hifenizadas na quebra de linha e normaliza espaços
const limparTexto = (t: string) => t.replace(/-\n/g, '').replace(/\s+/g, ' ').trim();

const cabecalhos = (chave: string) => ({ 'Api-Key': chave, 'Content-Type': 'application/json', 'X-Pinecone-Api-Version': '2025-04' });

function paraTrecho(id: string, metadata: Record<string, unknown> | undefined, score?: number): Trecho | null {
    if (!metadata || typeof metadata.texto !== 'string') return null;
    return {
        id,
        texto: limparTexto(metadata.texto),
        fonte: String(metadata.fonte ?? 'documento'),
        pagina: typeof metadata.pagina === 'number' ? metadata.pagina : undefined,
        rotulo: typeof metadata.rotulo === 'string' ? metadata.rotulo : undefined,
        score,
        metadata,
    };
}

export async function vetorDe(texto: string, cfg: ConfigDaBase): Promise<number[]> {
    const [vetor] = await gerarEmbeddings([texto], { tipo: 'query', apiKey: cfg.pinecone, prazoMs: PRAZO_DA_BUSCA_MS });
    return vetor;
}

// Os topK trechos mais próximos do vetor, com o score, do maior para o menor. Lança erro se a
// consulta falhar.
export async function consultar(vetor: number[], cfg: ConfigDaBase, { topK, filtro }: { topK: number; filtro?: Filtro }): Promise<Trecho[]> {
    const res = await fetch(`https://${cfg.host}/query`, {
        method: 'POST',
        headers: cabecalhos(cfg.pinecone),
        signal: AbortSignal.timeout(PRAZO_DA_BUSCA_MS),
        body: JSON.stringify({ vector: vetor, topK, namespace: NAMESPACE_DA_BASE, includeMetadata: true, ...(filtro ? { filter: filtro } : {}) }),
    });
    if (!res.ok) throw new Error(`Pinecone ${res.status}: ${await res.text()}`);
    const matches: { id: string; score: number; metadata?: Record<string, unknown> }[] = (await res.json()).matches || [];
    return matches.map((m) => paraTrecho(m.id, m.metadata, m.score)).filter((t): t is Trecho => t !== null);
}

// Os trechos com esses ids, na ordem pedida; os que não existem ficam de fora. Não gasta
// embedding: serve para abrir uma questão citada pelo número.
export async function lerTrechos(ids: string[], cfg: ConfigDaBase): Promise<Trecho[]> {
    if (!ids.length) return [];
    const params = new URLSearchParams({ namespace: NAMESPACE_DA_BASE });
    for (const id of ids) params.append('ids', id);
    const res = await fetch(`https://${cfg.host}/vectors/fetch?${params}`, {
        headers: cabecalhos(cfg.pinecone),
        signal: AbortSignal.timeout(PRAZO_DA_BUSCA_MS),
    });
    if (!res.ok) throw new Error(`Pinecone ${res.status}: ${await res.text()}`);
    const vetores: Record<string, { metadata?: Record<string, unknown> }> = (await res.json()).vectors || {};
    return ids.map((id) => paraTrecho(id, vetores[id]?.metadata)).filter((t): t is Trecho => t !== null);
}

// Trechos ao acaso dentro do filtro: um vetor aleatório não tem assunto, então os mais próximos
// dele saem misturados. Não gasta embedding.
export function sortear(cfg: ConfigDaBase, { topK, filtro }: { topK: number; filtro?: Filtro }): Promise<Trecho[]> {
    const vetor = Array.from({ length: DIMENSOES }, () => Math.random() * 2 - 1);
    return consultar(vetor, cfg, { topK, filtro });
}

// Busca por assunto: os trechos acima do limiar de relevância, até `quantos`. maiorScore fica
// gravado com a resposta: perguntas com score baixo apontam assuntos que faltam na base
// (npm run relatorio-chat). null = a busca não aconteceu; nesse caso `falha` diz o motivo.
export async function buscarTrechos(texto: string, cfg: ConfigDaBase, { quantos, buscados, filtro }: { quantos: number; buscados: number; filtro?: Filtro }):
    Promise<{ trechos: Trecho[]; maiorScore: number | null; falha?: FalhaDaBusca }> {
    try {
        const resultados = await consultar(await vetorDe(texto, cfg), cfg, { topK: buscados, filtro });
        console.log(`🔍 Pinecone: ${resultados.map((m) => m.score!.toFixed(3)).join(', ') || 'nenhum resultado'} (limiar ${LIMIAR_RELEVANCIA})`);
        return {
            trechos: resultados.filter((m) => m.score! >= LIMIAR_RELEVANCIA).slice(0, quantos),
            maiorScore: resultados.length ? Math.max(...resultados.map((m) => m.score!)) : null,
        };
    } catch (err) {
        // Sem a base, o prompt manda dizer que não há fontes para responder. O motivo vai para a
        // tela, para o estudante saber que a busca nas fontes não aconteceu.
        console.warn('⚠️ Busca na base indisponível:', err instanceof Error ? err.message : err);
        return { trechos: [], maiorScore: null, falha: motivoDaFalha(err) };
    }
}
