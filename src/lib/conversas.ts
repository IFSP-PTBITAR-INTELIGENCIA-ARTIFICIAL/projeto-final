import mongoose from 'mongoose';
import Conversa from '@/models/Conversa';

// Título da conversa, tirado da primeira pergunta, sem chamar a IA.
export function tituloDe(pergunta: unknown): string {
    const texto = String(pergunta ?? '').replace(/\s+/g, ' ').trim();
    if (!texto) return '';
    return texto.length > 60 ? `${texto.slice(0, 57)}…` : texto;
}

// A conversa que o chat mostra: a mais recente do visitante.
export async function conversaAtual(visitanteId: string, { criar = true } = {}) {
    const atual = await Conversa.findOne({ visitanteId }).sort({ createdAt: -1 });
    if (atual || !criar) return atual;
    return Conversa.create({ visitanteId });
}

// A conversa indicada pelo navegador, se for mesmo desse visitante; senão, a atual.
export async function conversaDoVisitante(visitanteId: string, conversaId: unknown, { criar = true } = {}) {
    if (mongoose.isValidObjectId(conversaId)) {
        const conversa = await Conversa.findOne({ _id: conversaId, visitanteId });
        if (conversa) return conversa;
    }
    return conversaAtual(visitanteId, { criar });
}
