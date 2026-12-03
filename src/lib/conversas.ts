import mongoose from 'mongoose';
import Conversa from '@/models/Conversa';

// Título da conversa, tirado da primeira pergunta, sem chamar a IA.
export function tituloDe(pergunta: unknown): string {
    const texto = String(pergunta ?? '').replace(/\s+/g, ' ').trim();
    if (!texto) return '';
    return texto.length > 60 ? `${texto.slice(0, 57)}…` : texto;
}

// A conversa que o chat mostra: a mais recente da pessoa.
export async function conversaAtual(userId: unknown, { criar = true } = {}) {
    const atual = await Conversa.findOne({ userId }).sort({ createdAt: -1 });
    if (atual || !criar) return atual;
    return Conversa.create({ userId });
}

// A conversa indicada pelo navegador, se for mesmo dessa pessoa; senão, a atual.
export async function conversaDoUsuario(userId: unknown, conversaId: unknown, { criar = true } = {}) {
    if (mongoose.isValidObjectId(conversaId)) {
        const conversa = await Conversa.findOne({ _id: conversaId, userId });
        if (conversa) return conversa;
    }
    return conversaAtual(userId, { criar });
}
