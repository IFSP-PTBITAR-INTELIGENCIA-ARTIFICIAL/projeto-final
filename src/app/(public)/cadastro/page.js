import { redirect } from "next/navigation"
import { usuarioLogado } from "@/lib/sessao"
import FormularioCadastro from "./FormularioCadastro"
import { NOME_DO_APP } from "@/lib/marca"

export const metadata = { title: `Criar conta | ${NOME_DO_APP}` }

// Quem já entrou vai direto para o chat, sem ver o formulário.
export default async function Cadastro() {
  if (await usuarioLogado()) redirect("/chatbot")
  return <FormularioCadastro />
}
