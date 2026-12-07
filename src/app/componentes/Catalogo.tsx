"use client";
import { useState, type ReactNode } from 'react';
import { Plus, Pencil, Trash2, X, Volume2, MessageCircle, ArrowRight, BookOpen } from 'lucide-react';
import Botao, { type VarianteBotao, type TamanhoBotao } from '@/components/ui/Botao';
import Aviso from '@/components/ui/Aviso';
import Selo from '@/components/ui/Selo';
import ConfirmarNaTela from '@/components/ui/ConfirmarNaTela';
import { Entrada, Selecao, AreaTexto } from '@/components/ui/Campo';
import Opcoes, { Marcar } from '@/components/ui/Opcoes';
import Bloco from '@/components/ui/Bloco';
import BarraDeAcoes, { TextoAdaptavel } from '@/components/ui/BarraDeAcoes';
import { NOME_DO_APP } from '@/lib/marca';
import styles from './catalogo.module.css';

const VARIANTES: VarianteBotao[] = ['principal', 'secundario', 'neutro', 'discreto', 'perigo', 'perigoDiscreto', 'claro'];
const TAMANHOS: TamanhoBotao[] = ['p', 'm', 'g'];
// Os tokens de cor, como em src/styles/variables.css
const CORES: Record<string, string[]> = {
    Marca: ['--marca', '--primary-vivo', '--primary', '--primary-dark', '--primary-fill', '--primary-dark-fill', '--primary-tint-weak', '--primary-tint', '--primary-tint-strong', '--primary-line', '--primary-soft'],
    'Menu lateral': ['--lateral-fundo', '--lateral-texto', '--lateral-hover', '--lateral-linha'],
    Neutros: ['--white', '--bg', '--surface', '--surface-muted', '--border', '--placeholder', '--text-primary', '--text-secondary'],
    Estados: ['--erro', '--erro-forte', '--erro-fill', '--erro-fundo', '--erro-borda', '--aviso', '--aviso-icone', '--aviso-fundo', '--aviso-borda'],
};
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
    return (
        <section className={styles.secao}>
            <h2>{titulo}</h2>
            {children}
        </section>
    );
}

export default function Catalogo() {
    const [confirmar, setConfirmar] = useState<'' | 'linha' | 'faixa' | 'falha'>('');
    const [areas, setAreas] = useState<string[]>(['Banco de dados']);
    const [aberto, setAberto] = useState('um');
    const [ligado, setLigado] = useState(false);

    return (
        <main className={styles.pagina}>
            <h1>Componentes do {NOME_DO_APP}</h1>
            <p className={styles.intro}>
                Cada componente de <code>src/components/ui</code> em todas as variações. Esta página só existe no <code>npm run dev</code>.
                As regras de uso estão em <code>docs/design-system.md</code>.
            </p>

            <Secao titulo="Cores (tokens de src/styles/variables.css)">
                {Object.entries(CORES).map(([grupo, tokens]) => (
                    <div key={grupo} className={styles.grupoCores}>
                        <h3>{grupo}</h3>
                        <ul className={styles.cores}>
                            {tokens.map((t) => (
                                <li key={t}><span className={styles.amostra} style={{ background: `var(${t})` }} /><code>{t}</code></li>
                            ))}
                        </ul>
                    </div>
                ))}
            </Secao>

            <Secao titulo="Botao">
                <table className={styles.tabela}>
                    <thead><tr><th>variante</th>{TAMANHOS.map((t) => <th key={t}>tamanho {t}</th>)}</tr></thead>
                    <tbody>
                        {VARIANTES.map((v) => (
                            <tr key={v} className={v === 'claro' ? styles.fundoEscuro : undefined}>
                                <th><code>{v}</code></th>
                                {TAMANHOS.map((t) => <td key={t}><Botao variante={v} tamanho={t}>Salvar</Botao></td>)}
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div className={styles.linha}>
                    <Botao icone={Plus} pilula>Com ícone e pílula</Botao>
                    <Botao variante="neutro" iconeDepois={ArrowRight}>Ícone depois</Botao>
                    <Botao variante="discreto" apenasIcone icone={Volume2} rotulo="Ouvir a resposta" />
                    <Botao variante="discreto" apenasIcone icone={X} rotulo="Tirar" tamanho="p" />
                    <Botao variante="neutro" aria-pressed={ligado} onClick={() => setLigado((x) => !x)}>{ligado ? 'Ligado' : 'Desligado'} (aria-pressed)</Botao>
                    <Botao carregando textoCarregando="Salvando...">Salvar</Botao>
                    <Botao disabled>Desativado</Botao>
                    <Botao href="/componentes" variante="secundario" icone={MessageCircle}>É um link</Botao>
                </div>
            </Secao>

            <Secao titulo="Aviso">
                <div className={styles.coluna}>
                    <Aviso tipo="erro">Não foi possível salvar. Confira a internet e tente de novo.</Aviso>
                    <Aviso tipo="alerta" papel="note">Esta resposta não consultou as fontes.</Aviso>
                    <Aviso tipo="sucesso">Senha alterada.</Aviso>
                    <Aviso tipo="info" papel={null}>A conversa fica guardada em Conversas.</Aviso>
                </div>
            </Secao>

            <Secao titulo="Selo">
                <div className={styles.linha}>
                    <Selo tipo="ok">Completo</Selo>
                    <Selo tipo="falta">Faltam 2</Selo>
                    <Selo tipo="erro">Corrigir</Selo>
                    <Selo>Opcional</Selo>
                    <Selo tipo="destaque" icone={false}>próxima</Selo>
                </div>
            </Secao>

            <Secao titulo="ConfirmarNaTela">
                <div className={styles.coluna}>
                    {confirmar === '' && (
                        <div className={styles.linha}>
                            <Botao variante="perigoDiscreto" tamanho="p" icone={Trash2} onClick={() => setConfirmar('linha')}>Excluir (linha)</Botao>
                            <Botao variante="perigoDiscreto" tamanho="p" icone={Trash2} onClick={() => setConfirmar('faixa')}>Apagar (faixa)</Botao>
                            <Botao variante="perigoDiscreto" tamanho="p" icone={Trash2} onClick={() => setConfirmar('falha')}>Excluir (que falha)</Botao>
                        </div>
                    )}
                    {confirmar === 'linha' && <ConfirmarNaTela pergunta="Excluir esta conversa? Não dá para desfazer." rotuloConfirmar="Excluir"
                        aoConfirmar={async () => { await espera(800); setConfirmar(''); }} aoCancelar={() => setConfirmar('')} />}
                    {confirmar === 'faixa' && <ConfirmarNaTela aparencia="faixa" tamanho="m" icone={Trash2} pergunta="Apagar esta conversa? Não dá para desfazer."
                        rotuloConfirmar="Apagar" aoConfirmar={async () => { await espera(800); setConfirmar(''); }} aoCancelar={() => setConfirmar('')} />}
                    {confirmar === 'falha' && <ConfirmarNaTela pergunta="Excluir? (o servidor vai falhar)" rotuloConfirmar="Excluir"
                        aoConfirmar={async () => { await espera(600); throw new Error('Não deu para excluir agora. Tente de novo.'); }} aoCancelar={() => setConfirmar('')} />}
                </div>
            </Secao>

            <Secao titulo="Campo: Entrada, Selecao e AreaTexto">
                <div className={styles.grade}>
                    <Entrada rotulo="Nome" obrigatorio placeholder="Ex.: Ana Souza" dica="Exemplo de campo com dica." />
                    <Entrada rotulo="Semestre" opcional placeholder="6" inputMode="numeric" />
                    <Entrada rotulo="Email" obrigatorio erro="Email é obrigatório." />
                    <Entrada rotulo="Senha" type="password" acessorio={<a href="#">Esqueci a senha</a>} />
                    <Selecao rotulo="Edição da prova"><option>Todas</option><option>2021</option></Selecao>
                    <Entrada rotulo="Linha compacta" compacto placeholder="compacto" />
                    <AreaTexto rotulo="Observações" opcional rows={3} className={styles.inteira} />
                </div>
            </Secao>

            <Secao titulo="Opcoes e Marcar">
                <div className={styles.coluna}>
                    <Opcoes rotulo="Áreas para revisar" opcoes={['Banco de dados', 'Engenharia de software', 'Redes', 'Algoritmos']} marcadas={areas}
                        alternar={(c) => setAreas((m) => (m.includes(c) ? m.filter((x) => x !== c) : [...m, c]))} />
                    <div className={styles.grade}>
                        <Marcar defaultChecked>Só questões objetivas</Marcar>
                        <Marcar>Incluir formação geral</Marcar>
                    </div>
                </div>
            </Secao>

            <Secao titulo="Bloco">
                <div className={styles.coluna}>
                    <Bloco id="um" titulo="1. Provas" descricao="Aberto: verde, com o conteúdo embaixo." icone={BookOpen}
                        aberto={aberto === 'um'} aoAlternar={(id) => setAberto(aberto === id ? '' : id)} situacao={{ tipo: 'falta', texto: 'Falta 1' }}>
                        <p>Conteúdo do bloco.</p>
                    </Bloco>
                    <Bloco id="dois" titulo="2. Disciplinas" descricao="Fechado: mostra a situação sem abrir." icone={Pencil}
                        aberto={aberto === 'dois'} aoAlternar={(id) => setAberto(aberto === id ? '' : id)} situacao={{ tipo: 'ok', texto: 'Completo' }}>
                        <p>Outro conteúdo.</p>
                    </Bloco>
                </div>
            </Secao>

            <Secao titulo="BarraDeAcoes (presa no pé da tela ao rolar)">
                <BarraDeAcoes mensagem="Dados salvos!">
                    <Botao variante="secundario" tamanho="g" pilula>Cadastrar</Botao>
                    <Botao tamanho="g" pilula><TextoAdaptavel longo="Salvar e perguntar à IA" curto="Salvar e perguntar" /></Botao>
                </BarraDeAcoes>
            </Secao>
        </main>
    );
}
