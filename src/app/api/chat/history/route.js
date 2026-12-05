import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { visitanteAtual } from '@/lib/visitante';
import ChatMessage from '@/models/ChatMessage';
import Conversa from '@/models/Conversa';
import { conversaAtual, conversaDoVisitante } from '@/lib/conversas';
import { comTitulos } from '@/lib/documentos';
import { LIMITE_POR_DIA, perguntasRestantesHoje } from '@/lib/limites';

// Mensagens da conversa pedida (?conversa=id, vinda da lista) ou, sem ela, da mais recente.
export async function GET(req) {
    try {
        // Quem nunca perguntou nada ainda não tem cookie de visitante nem conversa.
        const visitanteId = await visitanteAtual();
        if (!visitanteId) return NextResponse.json({ success: true, history: [], restantesHoje: LIMITE_POR_DIA, limiteDiario: LIMITE_POR_DIA, conversaId: null });

        await dbConnect();
        const pedida = new URL(req.url).searchParams.get('conversa');
        const conversa = pedida ? await conversaDoVisitante(visitanteId, pedida, { criar: false }) : await conversaAtual(visitanteId, { criar: false });
        // Perguntas que falharam ou foram apagadas ficam gravadas só para contar no limite de uso.
        const [history, restantesHoje] = await Promise.all([
            conversa
                ? ChatMessage.find({ conversaId: conversa._id, 'metadata.falhou': { $ne: true }, 'metadata.apagada': { $ne: true } }).sort({ timestamp: 1 }).lean()
                : [],
            perguntasRestantesHoje(visitanteId),
        ]);

        const formattedHistory = history.map(msg => ({
            id: msg._id,
            text: msg.text,
            sender: msg.sender,
            fontes: comTitulos(msg.metadata?.fontes),
            semBase: msg.metadata?.busca?.falha,
            avaliacao: msg.metadata?.avaliacao
        }));

        // Questão do modo treino esperando a resposta: o chat volta ao treino, com os botões das letras
        const treinoPendente = Boolean(conversa?.treino?.questaoId);
        return NextResponse.json({ success: true, history: formattedHistory, restantesHoje, limiteDiario: LIMITE_POR_DIA, conversaId: conversa?._id ?? null, treinoPendente });
    } catch (error) {
        console.error("Erro ao buscar histórico:", error);
        return NextResponse.json({ success: false, message: 'Não conseguimos falar com o servidor agora. Tente de novo em alguns instantes.' }, { status: 500 });
    }
}

// Apaga a conversa aberta (?conversa=id) e abre uma nova, vazia.
export async function DELETE(req) {
    try {
        const visitanteId = await visitanteAtual();
        if (!visitanteId) return NextResponse.json({ success: true, message: 'Nada para apagar', conversaId: null });

        await dbConnect();
        const conversa = await conversaDoVisitante(visitanteId, new URL(req.url).searchParams.get('conversa'));
        // Apagar tudo zerava o limite diário, que conta as perguntas gravadas: bastava apagar a
        // conversa para fazer mais perguntas. As perguntas das últimas 24h ficam só como registro,
        // sem o texto, e o resto é apagado de fato.
        const desde = new Date(Date.now() - 86_400_000);
        await ChatMessage.updateMany(
            { conversaId: conversa._id, sender: 'user', createdAt: { $gte: desde } },
            { $set: { text: '[apagada]', 'metadata.apagada': true } },
        );
        await ChatMessage.deleteMany({ conversaId: conversa._id, $or: [{ sender: 'bot' }, { createdAt: { $lt: desde } }] });
        await Conversa.deleteOne({ _id: conversa._id });
        const nova = await Conversa.create({ visitanteId });

        return NextResponse.json({ success: true, message: 'Conversa apagada', conversaId: nova._id });
    } catch (error) {
        console.error("Erro ao apagar histórico:", error);
        return NextResponse.json({ success: false, message: 'Não conseguimos falar com o servidor agora. Tente de novo em alguns instantes.' }, { status: 500 });
    }
}
