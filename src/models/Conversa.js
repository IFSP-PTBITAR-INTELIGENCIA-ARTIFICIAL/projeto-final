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
    ultimaMensagemEm: { type: Date, default: null },
    // Modo treino (src/lib/modos.ts). O gabarito da questão em aberto fica aqui, no servidor: o
    // navegador e a IA só o recebem depois da resposta do estudante.
    treino: {
        questaoId: { type: String, default: null }, // em aberto; null depois da correção
        gabarito: String,
        assunto: String // o pedido do estudante ("banco de dados"), para "outra" seguir nele
    },
    // Questões já apresentadas no treino desta conversa, para não repetir (as últimas 60)
    treinoFeitas: { type: [String], default: [] },
    // A última questão explicada ou corrigida: "e a alternativa C?" continua nela
    ultimaQuestao: { type: String, default: null }
}, { timestamps: true });

// A conversa atual é a mais recente de cada visitante.
ConversaSchema.index({ visitanteId: 1, createdAt: -1 });
// A lista de conversas vem pela última mensagem.
ConversaSchema.index({ visitanteId: 1, ultimaMensagemEm: -1 });

export default mongoose.models.Conversa || mongoose.model('Conversa', ConversaSchema);
