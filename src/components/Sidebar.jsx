"use client"
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MessageCircle, House, GraduationCap } from 'lucide-react';
import { NOME_DO_APP } from '@/lib/marca';
import BotaoTema from './BotaoTema';
import styles from './Sidebar.module.css';

// Ícones de traço (lucide), os mesmos da página inicial: os emojis mudavam de desenho em cada
// aparelho e davam um ar pouco sério à navegação.
const LINKS = [
    { href: '/', icone: House, rotulo: 'Início' },
    { href: '/chatbot', icone: MessageCircle, rotulo: 'Assistente' },
];

const ativo = (pathname, href) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

export default function Sidebar() {
    const pathname = usePathname();

    return (
        <aside className={styles.sidebar}>
            <div className={styles.marca}>
                <div style={{ background: 'var(--primary-dark-fill)', padding: '10px', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <GraduationCap size={24} aria-hidden="true" color="var(--white)" />
                </div>
                <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '700', color: 'var(--primary-dark)', letterSpacing: '-0.5px' }}>{NOME_DO_APP}</h2>
            </div>

            <nav className={styles.nav}>
                {LINKS.map(({ href, icone: Icone, rotulo }) => (
                    <Link key={href} href={href} className={`${styles.link} ${ativo(pathname, href) ? styles.ativo : ''}`}>
                        <Icone size={20} aria-hidden="true" className={styles.icone} /> <span className={styles.rotulo}>{rotulo}</span>
                    </Link>
                ))}
            </nav>

            {/* Tema: no computador, botão com texto no pé da barra; no celular, só o ícone, na
                ponta da navegação do rodapé (ver Sidebar.module.css). */}
            <div className={styles.rodape}>
                <BotaoTema larguraTotal />
            </div>
            <div className={styles.temaCelular}>
                <BotaoTema variante="discreto" apenasIcone />
            </div>
        </aside>
    );
}
