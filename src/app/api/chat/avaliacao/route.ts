import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/mongodb';
import ChatMessage from '@/models/ChatMessage';
import { visitanteAtual } from '@/lib/visitante';

// 👍/👎 do estudante numa resposta. avaliacao null desfaz a avaliação.
// As respostas mal avaliadas aparecem em npm run relatorio-chat, para a Frente 3.
export async function POST(req: Request) {
    const visitanteId = await visitanteAtual();
    if (!visitanteId) return NextResponse.json({ success: false, message: 'Resposta não encontrada.' }, { status: 404 });

    const { id, avaliacao } = await req.json().catch(() => ({}));
    if (!mongoose.isValidObjectId(id) || ![null, 'boa', 'ruim'].includes(avaliacao)) {
        return NextResponse.json({ success: false, message: 'Avaliação inválida.' }, { status: 400 });
    }

    await dbConnect();
    // visitanteId no filtro: cada navegador só avalia as respostas das próprias conversas.
    const { matchedCount } = await ChatMessage.updateOne(
        { _id: id, visitanteId, sender: 'bot' },
        avaliacao ? { $set: { 'metadata.avaliacao': avaliacao } } : { $unset: { 'metadata.avaliacao': 1 } },
    );
    if (!matchedCount) return NextResponse.json({ success: false, message: 'Resposta não encontrada.' }, { status: 404 });
    return NextResponse.json({ success: true });
}
