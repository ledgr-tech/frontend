"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

/**
 * Uma empresa da conta, como o seletor a mostra: o `razao_social` e o `cnpj` vêm do `GET /me`; `nome` é o
 * mostrado, o `nome_exibicao` (backend #236) ou, sem ele, a razão social. `integracaoSistemaConfigurada`
 * vem de `integracao_sistema_configurada` (backend #253); ausente ou diferente de `true` é falso. `sistemaGestao`
 * é o texto livre de `sistema_gestao` (backend #321): null sem resposta, ausente num backend anterior.
 */
export type EmpresaDaConta = {
  id: string;
  razaoSocial: string;
  nome: string;
  cnpj: string;
  integracaoSistemaConfigurada?: boolean;
  acessoExpiraEm?: string;
  sistemaGestao?: string | null;
};

type Valor = { acessoPorEmpresa: boolean; restrito: boolean; ativa: EmpresaDaConta; empresas: EmpresaDaConta[] };

const Contexto = createContext<Valor | null>(null);

/**
 * A empresa que a aba está vendo (a da URL, `/e/<uuid>/...`) e as demais da conta. Quem monta é o layout
 * de `app/(app)/e/[empresa]`; fora dele (a vitrine da landing, os testes) não há empresa ativa.
 */
export function ProvedorDaEmpresa({
  ativa,
  acessoPorEmpresa = false,
  restrito = false,
  empresas,
  children,
}: {
  acessoPorEmpresa?: boolean;
  restrito?: boolean;
  ativa: EmpresaDaConta;
  empresas: EmpresaDaConta[];
  children: ReactNode;
}) {
  const valor = useMemo(() => ({ ativa, empresas, acessoPorEmpresa, restrito }), [ativa, empresas, acessoPorEmpresa, restrito]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** A empresa ativa da aba; null fora do provedor. */
export function useEmpresaAtiva(): EmpresaDaConta | null {
  return useContext(Contexto)?.ativa ?? null;
}

/** Todas as empresas do escritório, para o seletor; vazio fora do provedor. */
export function useEmpresasDaConta(): EmpresaDaConta[] {
  return useContext(Contexto)?.empresas ?? [];
}

export function useAcessoPorEmpresa() {
  return useContext(Contexto)?.acessoPorEmpresa ?? false;
}

export function useAcessoRestrito() {
  return useContext(Contexto)?.restrito ?? false;
}
