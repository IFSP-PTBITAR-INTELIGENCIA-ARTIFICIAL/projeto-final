// Questões das provas na base do chat: como achar uma pelo número, como mostrá-la no treino e
// como ler a resposta do estudante. Os ids vêm de scripts/ingerir-base.mjs: questao-2011-Q23
// (objetiva) e questao-2011-D02 (discursiva).
import type { Filtro, Trecho } from '@/lib/base';
import { tituloDoDocumento, urlDoDocumento } from '@/lib/documentos';

// As edições do índice. 2017 e 2021 ficam de fora de propósito: são as provas do módulo de
// avaliação, e o assistente não pode tê-las visto.
export const EDICOES_NA_BASE = [2008, 2011, 2014];

// Questões que dá para treinar: objetivas com gabarito (as anuladas ficam de fora)
export const FILTRO_DO_TREINO: Filtro = { tipo: { $eq: 'questao' }, tipoDaQuestao: { $eq: 'objetiva' }, anulada: { $eq: false } };
export const FILTRO_DE_QUESTOES: Filtro = { tipo: { $eq: 'questao' } };

export type QuestaoCitada =
    | { ano: number; numero: number; ids: string[] }
    | { anoForaDaBase: number }
    | { ano: number } // só o ano, sem número: a busca por assunto procura nessa edição
    | null;

// "questão 23 de 2011", "a 23 do enade 2011", "2011 q23", "discursiva 2 de 2014"
export function questaoCitada(texto: string): QuestaoCitada {
    const ano = texto.match(/\b(20[0-2]\d)\b/);
    if (!ano) return null;
    const edicao = Number(ano[1]);
    if (!EDICOES_NA_BASE.includes(edicao)) return { anoForaDaBase: edicao };
    // O número: depois de "questão", "q", "nº" ou sozinho; nunca o próprio ano.
    const semAno = texto.replace(ano[0], ' ');
    const numero = semAno.match(/\b(?:quest[aã]o|discursiva|q|n[º°o]?\.?)\s*(\d{1,2})\b/i) ?? semAno.match(/\b(\d{1,2})\b/);
    if (!numero) return { ano: edicao };
    const n = Number(numero[1]);
    if (n < 1 || n > 40) return { ano: edicao };
    const dois = String(n).padStart(2, '0');
    // Discursiva só quando o texto diz; senão, a objetiva primeiro (na de 2008, as discursivas
    // têm números próprios, como a 38, e só existe o id D38).
    const ids = /discursiva/i.test(texto) ? [`questao-${edicao}-D${dois}`] : [`questao-${edicao}-Q${dois}`, `questao-${edicao}-D${dois}`];
    return { ano: edicao, numero: n, ids };
}

// A letra que o estudante marcou: "C", "letra c", "é a C", "acho que é a b.", "alternativa (d)"
export function letraDaResposta(texto: string): string | null {
    const m = texto.trim().match(/^(?:(?:acho que|minha resposta|resposta|marquei|marco|eu marco|é|e|letra|alternativa|opção|opcao|a|o)[\s:]+)*\(?([a-e])\)?\s*[.!]?$/i);
    return m ? m[1].toUpperCase() : null;
}

// "outra", "próxima", "pular", "outra questão sobre redes". assunto: o que veio depois de
// "sobre", ou null para manter o assunto anterior.
export function pedidoDeOutra(texto: string): { assunto: string | null } | null {
    const m = texto.trim().match(/^(?:outra|nova|pr[oó]xima|pular|pula|mais uma)(?:\s+quest[aã]o)?(?:\s+(?:sobre|de|em)\s+(.+?))?\s*[.!?]?$/i);
    return m ? { assunto: m[1]?.trim() || null } : null;
}

// Sem assunto definido: sorteia entre todas
export const querQualquer = (texto: string) =>
    /\b(qualquer|aleat[oó]ri\w*|sorte(?:ar|ie|ia)\w*|tanto faz|surpresa)\b/i.test(texto);

// O texto vai no markdown do chat: sem isto, um * de um código vira itálico.
const semMarkdown = (t: string) => t.replace(/([\\`*_[\]<>#|~])/g, '\\$1');

// A questão como na prova, para o estudante resolver: sem o tema e sem o gabarito, que estão no
// texto indexado (por isso usa os campos enunciado e alternativas, gravados à parte na ingestão).
export function questaoParaResolver(q: Trecho): string {
    const m = q.metadata;
    const rotulo = q.rotulo ?? 'Questão do ENADE';
    const componente = m.componente === 'geral' ? 'formação geral' : 'componente específico';
    const alternativas = Array.isArray(m.alternativas) ? (m.alternativas as string[]) : [];
    const partes = [
        `**${rotulo}** · ${componente}`,
        semMarkdown(String(m.enunciado ?? '')),
        ...alternativas.map((a) => {
            const [, letra, resto] = a.match(/^([A-E])\)\s*([\s\S]*)$/) ?? [null, '', a];
            return letra ? `**${letra})** ${semMarkdown(resto)}` : semMarkdown(a);
        }),
    ];
    if (m.temFigura) {
        const url = urlDoDocumento(q.fonte);
        const onde = q.pagina ? `p. ${q.pagina} do PDF` : 'a prova original';
        partes.push(`> 🖼️ Esta questão tem uma figura, um diagrama ou um código que não aparece completo aqui. Veja na ${url ? `[prova original, ${onde}](${url}${q.pagina ? `#page=${q.pagina}` : ''})` : `prova original (${onde})`}.`);
    }
    partes.push('Responda com a letra da alternativa. Se quiser, peça uma dica antes.');
    partes.push(`📘 Fonte: ${tituloDoDocumento(q.fonte)}, ${rotulo.replace(/^ENADE \d{4}, /, '')}`);
    return partes.join('\n\n');
}

// Raízes das palavras que só a alternativa correta tem (nem o enunciado, nem as outras): uma
// dica que usa uma delas entrega a resposta ("pense nas regras semânticas", com a E sendo
// "integridade semântica"). Os 6 primeiros caracteres, sem acento, pegam plural e flexões.
const raizes = (t: string) => new Set((t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z]{5,}/g) ?? []).map((p) => p.slice(0, 6)));

export function raizesDaResposta(q: Trecho, gabarito: string): string[] {
    const alternativas = Array.isArray(q.metadata.alternativas) ? (q.metadata.alternativas as string[]) : [];
    const certa = alternativas.find((a) => a.startsWith(`${gabarito})`));
    if (!certa) return [];
    const comuns = raizes([String(q.metadata.enunciado ?? ''), ...alternativas.filter((a) => a !== certa)].join(' '));
    return [...raizes(certa.slice(2))].filter((r) => !comuns.has(r));
}

// A palavra da resposta que o texto usou, ou null
export function entregaAResposta(texto: string, raizesDaCerta: string[]): string | null {
    if (!raizesDaCerta.length) return null;
    const usadas = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z]{5,}/g) ?? [];
    return usadas.find((p) => raizesDaCerta.includes(p.slice(0, 6))) ?? null;
}

// Só o que o estudante vê enquanto resolve, para a IA dar uma dica sem conhecer o gabarito
export function textoSemGabarito(q: Trecho): string {
    const m = q.metadata;
    const alternativas = Array.isArray(m.alternativas) ? (m.alternativas as string[]) : [];
    return [String(m.enunciado ?? ''), ...alternativas].join('\n').replace(/\s+/g, ' ').trim();
}
