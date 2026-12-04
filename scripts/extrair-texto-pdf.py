"""
Gera o arquivo acompanhante ".txt" de uma prova do ENADE, que a ingestão e o
extrator de questões usam no lugar do PDF. Resolve quatro problemas da extração
direta (unpdf):

1. Duas colunas. Várias páginas trazem duas questões lado a lado, e a extração
   misturava as colunas ("QUESTÃO 07" e "QUESTÃO 08" seguidas, depois o texto
   das duas). Aqui os blocos de texto saem na ordem de leitura: os de largura
   inteira na ordem da página e, entre eles, a coluna da esquerda inteira antes
   da direita. A divisão entre as colunas é medida em cada página, porque nem
   sempre fica no meio (em 2008, a coluna da direita é mais larga).

2. Fontes sem o mapa de caracteres. Nas provas de 2014 e 2017 (Calibri no
   texto, Courier New no código), a extração devolve o número de cada desenho
   de letra (glifo) no lugar da letra ("Ă" no lugar de "a"), e as maiúsculas
   mais comuns somem. O pdfminer entrega esses números como "(cid:N)", e cada
   um é trocado pela letra que ocupa aquela posição na mesma fonte instalada no
   Windows (a de cada letra, pelo nome da fonte no PDF). As ligaduras ("ti",
   "fi") vêm da tabela de substituições da fonte. Fica melhor que o OCR: sai
   exato e mantém as quebras de linha, de que o extrator de questões precisa
   para separar as alternativas.

3. Espaços falsos. Em 2021, o Word deixou um espaço por cima de cada ligadura,
   e as palavras saíam partidas ("questi onada"). O espaço que começa antes de a
   letra anterior terminar é descartado.

4. Páginas que são só imagem (a questão 31 de 2021). Elas saem vazias da
   extração; se houver um "arquivo.ocr.txt" ao lado do PDF, gerado pelo
   scripts/ocr-pdf.ps1, o texto dessas páginas vem dele. O script avisa quais
   páginas ficaram sem texto.

Uso (a decodificação das fontes precisa do Windows, que tem a Calibri e a Courier New):
    python -m pip install pdfminer.six fonttools
    python scripts/extrair-texto-pdf.py docs-enade/provas/*.pdf docs-enade/padrao-respostas-discursivas/*.pdf

Os gabaritos ficam de fora: são tabelas, que aqui sairiam coluna por coluna (todos os números,
depois todas as letras). A extração direta já os lê linha a linha.

Grava docs-enade/provas/arquivo.txt, com as páginas separadas por form feed
(o mesmo formato do ocr-pdf.ps1).
"""
import re
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from pdfminer.high_level import extract_pages
from pdfminer.layout import LTChar, LTTextContainer, LTTextLine

FONTES = Path("C:/Windows/Fonts")
# Nome da fonte no PDF (sem o prefixo do subconjunto, "MCJPGL+") -> arquivo no Windows.
# As variações da Calibri numeram os glifos do mesmo jeito; a Courier New, não.
ARQUIVO_DA_FONTE = {
    "Calibri": "calibri.ttf",
    "Calibri-Bold": "calibrib.ttf",
    "Calibri-Italic": "calibrii.ttf",
    "Calibri-BoldItalic": "calibriz.ttf",
    "CourierNewPSMT": "cour.ttf",
    "CourierNewPS-BoldMT": "courbd.ttf",
}
CID = re.compile(r"\(cid:(\d+)\)")
# Ligaduras que a fonte mapeia para os caracteres de apresentação ("ﬁ", U+FB01): viram as
# letras separadas, para a busca encontrar "fila" escrito normalmente.
LIGADURAS = {"\ufb00": "ff", "\ufb01": "fi", "\ufb02": "fl", "\ufb03": "ffi", "\ufb04": "ffl", "\ufb05": "st", "\ufb06": "st"}
# Uma página com menos que isto de texto é tratada como imagem.
MINIMO_DE_TEXTO = 200
SEPARADOR_DE_PAGINA = "\f"


def tabela_da_fonte(caminho: Path) -> dict[int, str]:
    """Número do glifo -> texto, incluindo ligaduras e variantes."""
    fonte = TTFont(str(caminho))
    nomes = fonte.getGlyphOrder()
    # Um glifo pode servir a vários caracteres: fica o de código menor, o comum. Sem isso, o
    # hífen saía como hífen invisível (U+00AD) e o ";" como o ponto e vírgula grego (U+037E).
    letra_do_nome: dict[str, str] = {}
    for cp, nome in sorted(fonte.getBestCmap().items(), reverse=True):
        letra_do_nome[nome] = LIGADURAS.get(chr(cp), chr(cp))

    def texto_do(nome: str) -> str | None:
        if nome in letra_do_nome:
            return letra_do_nome[nome]
        return letra_do_nome.get(nome.split(".")[0])  # variantes: "a.alt", "one.lf"

    tabela = {gid: t for gid, nome in enumerate(nomes) if (t := texto_do(nome))}

    # Ligaduras: o desenho "ti" é um glifo só, sem letra própria no mapa.
    if "GSUB" in fonte:
        for lookup in fonte["GSUB"].table.LookupList.Lookup:
            for sub in lookup.SubTable:
                sub = getattr(sub, "ExtSubTable", sub)
                for primeira, ligaduras in getattr(sub, "ligatures", {}).items():
                    for lig in ligaduras:
                        partes = [texto_do(n) for n in [primeira, *lig.Component]]
                        gid = fonte.getGlyphID(lig.LigGlyph)
                        if gid not in tabela and all(partes):
                            tabela[gid] = "".join(partes)
    return tabela


def divisao_das_colunas(blocos: list, largura: float) -> float | None:
    """
    Posição (x) que separa as duas colunas: a que menos blocos atravessam, com texto dos dois
    lados. None se a página tem uma coluna só.
    """
    melhor = None
    for x in range(int(largura * 0.3), int(largura * 0.7), 2):
        cruzam = sum(1 for b in blocos if b.x0 < x - 2 and b.x1 > x + 2)
        esquerda = sum(1 for b in blocos if b.x1 <= x + 2)
        direita = sum(1 for b in blocos if b.x0 >= x - 2)
        if esquerda < 2 or direita < 2:
            continue
        # Menos cruzamentos ganha; no empate, a mais perto do meio.
        nota = (cruzam, abs(x - largura / 2))
        if melhor is None or nota < melhor[0]:
            melhor = (nota, x)
    if melhor is None:
        return None
    # Uma coluna só: quase tudo atravessa qualquer divisão.
    cruzam = melhor[0][0]
    return None if cruzam > len(blocos) / 2 else melhor[1]


def em_ordem_de_leitura(blocos: list, largura: float) -> list:
    """Largura inteira na ordem da página; entre eles, coluna esquerda e depois a direita."""
    blocos = sorted(blocos, key=lambda b: (-b.y1, b.x0))
    meio = divisao_das_colunas(blocos, largura)
    if meio is None:
        return blocos
    ordem, faixa = [], []

    def fechar_faixa():
        esquerda = [b for b in faixa if b.x1 <= meio + 2]
        direita = [b for b in faixa if b not in esquerda]
        ordem.extend(esquerda + direita)  # cada lado já está de cima para baixo
        faixa.clear()

    for b in blocos:
        if b.x0 < meio - 2 and b.x1 > meio + 2:  # largura inteira
            fechar_faixa()
            ordem.append(b)
        else:
            faixa.append(b)
    fechar_faixa()
    return ordem


def extrair(pdf: Path) -> None:
    tabelas: dict[str, dict[int, str] | None] = {}
    sem_letra: dict[str, int] = {}

    def tabela_para(nome_no_pdf: str) -> dict[int, str] | None:
        nome = nome_no_pdf.split("+")[-1]
        if nome not in tabelas:
            arquivo = ARQUIVO_DA_FONTE.get(nome)
            caminho = FONTES / arquivo if arquivo else None
            tabelas[nome] = tabela_da_fonte(caminho) if caminho and caminho.exists() else None
        return tabelas[nome]

    def letra(c: LTChar) -> str:
        texto = c.get_text()
        m = CID.fullmatch(texto)
        if not m:
            return LIGADURAS.get(texto, texto)
        tabela = tabela_para(c.fontname)
        gid = int(m.group(1))
        if tabela and gid in tabela:
            return tabela[gid]
        chave = f"{c.fontname.split('+')[-1]}:{gid}"
        sem_letra[chave] = sem_letra.get(chave, 0) + 1
        return "\ufffd"

    def texto_de(obj) -> str:
        if isinstance(obj, LTChar):
            return letra(obj)
        if isinstance(obj, LTTextLine):
            # Em 2021, o Word deixou um espaço por cima de cada ligadura ("questi onada"): o
            # espaço começa antes de a letra anterior terminar. Esse espaço é descartado.
            partes, anterior = [], None
            for c in obj:
                if isinstance(c, LTChar):
                    if c.get_text() == " " and anterior is not None and c.x0 < anterior.x1 - 1:
                        continue
                    anterior = c
                partes.append(texto_de(c))
            return "".join(partes)
        if hasattr(obj, "__iter__"):
            return "".join(texto_de(x) for x in obj)
        return obj.get_text() if hasattr(obj, "get_text") else ""

    paginas = []
    for pagina in extract_pages(str(pdf)):
        blocos = [el for el in pagina if isinstance(el, LTTextContainer)]
        paginas.append("".join(texto_de(b) for b in em_ordem_de_leitura(blocos, pagina.width)))

    # Páginas que são só imagem: o texto vem do OCR, se houver.
    ocr_arquivo = pdf.with_suffix(".ocr.txt")
    ocr = ocr_arquivo.read_text(encoding="utf-8-sig").split(SEPARADOR_DE_PAGINA) if ocr_arquivo.exists() else None
    sem_texto = []
    for i, p in enumerate(paginas):
        if len(p.strip()) >= MINIMO_DE_TEXTO:
            continue
        if ocr and i < len(ocr) and len(ocr[i].strip()) > len(p.strip()):
            paginas[i] = f"[texto da página {i + 1} reconhecido por OCR]\n{ocr[i]}\n"
        else:
            sem_texto.append(i + 1)

    saida = pdf.with_suffix(".txt")
    # Quebra de linha "\n": no Windows, o padrão gravaria "\r\n".
    saida.write_text(SEPARADOR_DE_PAGINA.join(paginas), encoding="utf-8", newline="\n")

    print(f"{saida}: {len(paginas)} página(s).")
    if sem_letra:
        print("  glifos sem letra conhecida (aparecem como \ufffd):", sorted(sem_letra.items(), key=lambda x: -x[1])[:10])
    sem_tabela = [n for n, t in tabelas.items() if t is None]
    if sem_tabela:
        print("  fontes sem tabela (acrescente em ARQUIVO_DA_FONTE, se o texto delas sair errado):", sem_tabela)
    if sem_texto:
        print(f"  páginas sem texto: {sem_texto}. Se tiverem conteúdo, gere {ocr_arquivo.name} com scripts/ocr-pdf.ps1 e rode de novo.")


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for arquivo in sys.argv[1:]:
        extrair(Path(arquivo))


if __name__ == "__main__":
    main()
