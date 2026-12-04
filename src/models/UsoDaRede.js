import mongoose from 'mongoose';

// Uma linha por pergunta, com a rede (IP) de onde veio, para o limite por rede
// (src/lib/limites.ts). O IP não é guardado: só um resumo (hash) dele, que não volta ao IP.
// O MongoDB apaga cada linha 26 horas depois (índice TTL): dá para contar o dia todo, desde a
// meia-noite, e a coleção não cresce.
const UsoDaRedeSchema = new mongoose.Schema({
    rede: { type: String, required: true },
    criadaEm: { type: Date, default: Date.now, expires: 26 * 60 * 60 }
});

UsoDaRedeSchema.index({ rede: 1, criadaEm: -1 });

export default mongoose.models.UsoDaRede || mongoose.model('UsoDaRede', UsoDaRedeSchema);
