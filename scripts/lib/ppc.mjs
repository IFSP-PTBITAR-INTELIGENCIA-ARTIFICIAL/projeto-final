// Leitura do texto do PPC (docs-enade/ppc/), comum ao extrator de disciplinas e à ingestão.
// O PDF é digitalizado: o texto vem do OCR (scripts/ocr-pdf.ps1), uma linha por página, com as
// páginas separadas por form feed.
import fs from 'node:fs';
import path from 'node:path';

/** Caminho do ".txt" do PPC; para o script se ele não existir. */
export function acharTextoDoPpc(pasta) {
    const dir = path.join(pasta, 'ppc');
    const txt = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => /\.txt$/i.test(f) && !/\.ocr\.txt$/i.test(f));
    if (!txt) {
        console.error(`Nenhum texto do PPC em ${dir}. Gere-o com scripts/ocr-pdf.ps1 (o PDF é digitalizado).`);
        process.exit(1);
    }
    return path.join(dir, txt);
}

// Cabeçalho e rodapé de cada página, com os erros do OCR ("ANÁUSE E DESENVOCVIMENTO"). O
// cabeçalho nem sempre abre a página: o OCR às vezes põe antes dele o número da seção ("9. SÃO
// PAULO PIRITUBA ... COMPONENTES CURRICULARES"), que fica.
const CABECALHO = /(?:^\W{0,3}|\s)(?:o\s+)?SÃO PAULO PIRITUBA TECNOLOGIA EM \S+ E \S+ DE SISTEMAS\s*/;
// O OCR às vezes põe uma palavra solta entre o rodapé e o número ("Sistemas em: 172").
const RODAPE = /\s*Projeto Pedagógico do Curso de Tecnologia em Análise e Desenvolvimento de Sistemas(?:\s+\S{1,4}){0,2}\s+\d+\s*$/;

/** Páginas do PPC, sem cabeçalho e rodapé, cada uma numa linha só. Índice 0 = página 1 do PDF. */
export function paginasDoPpc(arquivo) {
    return fs.readFileSync(arquivo, 'utf-8').replace(/^﻿/, '').split('\f')
        .map((p) => p.normalize('NFC').replace(/\s+/g, ' ').trim().replace(CABECALHO, ' ').trim().replace(RODAPE, ''));
}
