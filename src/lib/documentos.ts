import catalogo from './documentos.json';

// Catálogo dos documentos da base: o Pinecone guarda só o nome do arquivo, que não diz muito a
// quem lê a resposta. Documento novo entra aqui junto com a ingestão (scripts/check-pdfs.mjs
// avisa quem estiver faltando). url: link para o documento original (INEP ou IFSP).
// Exemplo: "2021_PV_tecnologia_analise_desenvolvimento_sistemas.pdf": { "titulo": "ENADE 2021 — prova de ADS", "url": "https://..." }
type Documento = { titulo: string; url?: string };
const CATALOGO: Record<string, Documento> = catalogo;

// Nome do documento no rótulo do trecho que vai para a IA (src/app/api/llm/route.ts).
export function tituloDoDocumento(arquivo: string) {
    return CATALOGO[arquivo]?.titulo ?? arquivo;
}

// Link para o documento original, quando há (as provas, no site do INEP)
export function urlDoDocumento(arquivo: string) {
    return CATALOGO[arquivo]?.url;
}

// Aplicado na leitura, não na gravação: corrigir um título no catálogo vale também para
// as respostas já salvas.
export function comTitulos(fontes: unknown) {
    if (!Array.isArray(fontes)) return fontes;
    return fontes.map((f) => {
        const fonte = typeof f === 'string' ? { fonte: f, paginas: [] } : f;
        const doc = CATALOGO[fonte?.fonte];
        return doc ? { ...fonte, titulo: doc.titulo, url: doc.url } : fonte;
    });
}
