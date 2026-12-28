import type { ReactNode } from "react";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";

const EMPRESA = {
  id: "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20",
  razaoSocial: "Telha Certa Ltda",
  nome: "Telha Certa",
  cnpj: "12345678000195",
};

/** A tela dentro de uma empresa, como no app: fora dela o aviso ao sair não liga. */
export const naEmpresa = (tela: ReactNode) => (
  <ProvedorDaEmpresa ativa={EMPRESA} empresas={[EMPRESA]}>
    {tela}
  </ProvedorDaEmpresa>
);

/** O navegador pergunta antes de fechar ou recarregar quando alguém cancela o `beforeunload`. */
export const perguntaAoSair = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
