import mongoose from 'mongoose';

// Cada conversa do chat. As mensagens apontam para ela (ChatMessage.conversaId).
// O chat abre na mais recente ("Nova conversa" cria outra); as anteriores ficam no botão
// "Conversas" (GET /api/conversas).
const ConversaSchema = new mongoose.Schema({
    // Navegador dono da conversa (cookie anônimo, src/lib/visitante.ts)
    visitanteId: {
        type: String,
        required: true
    },
    // Tirado da primeira pergunta, sem chamar a IA
    titulo: { type: String, default: '' },
    perguntas: { type: Number, default: 0 },
    ultimaMensagemEm: { type: Date, default: null }
}, { timestamps: true });

// A conversa atual é a mais recente de cada visitante.
ConversaSchema.index({ visitanteId: 1, createdAt: -1 });
// A lista de conversas vem pela última mensagem.
ConversaSchema.index({ visitanteId: 1, ultimaMensagemEm: -1 });

export default mongoose.models.Conversa || mongoose.model('Conversa', ConversaSchema);
