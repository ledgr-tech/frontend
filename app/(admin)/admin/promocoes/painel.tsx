"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { NOME_DO_PLANO } from "@/lib/assinatura";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { formatarDataHora } from "../../../(app)/e/[empresa]/dashboard/resumo";
import { criarPromocao, encerrarPromocao } from "../acoes";
import type { Promocao } from "../promocao";

export function PainelDePromocoes({ itens, hoje, limite }: { itens: Promocao[]; hoje: string; limite: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [criando, criar] = useState(false);
  const [meses, repetir] = useState(false);
  const [encerrando, confirmar] = useState<string>();
  const [mensagem, informar] = useState("");
  const [erro, falhou] = useState("");

  function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const form = new FormData(evento.currentTarget);
    informar("");
    falhou("");
    iniciar(async () => {
      try {
        const r = await criarPromocao(form);
        if (!r.ok) return falhou(r.erro);
        informar(`Promoção criada. Código ${r.dados.codigo}.`);
        criar(false);
        repetir(false);
        router.refresh();
      } catch {
        falhou(SEM_SERVIDOR);
      }
    });
  }

  function encerrar(id: string) {
    informar("");
    falhou("");
    iniciar(async () => {
      try {
        const r = await encerrarPromocao(id);
        if (!r.ok) return falhou(r.erro);
        confirmar(undefined);
        informar(`O código ${r.dados.codigo} não aceita novas adesões.`);
        router.refresh();
      } catch {
        falhou(SEM_SERVIDOR);
      }
    });
  }

  return (
    <>
      <div className="adm-barra">
        <span className="adm-texto">Os códigos valem para todos os períodos do plano escolhido.</span>
        {!criando && (
          <button
            className="btn btn-primary"
            disabled={pendente}
            onClick={() => {
              criar(true);
              confirmar(undefined);
              falhou("");
              informar("");
            }}
          >
            Nova promoção
          </button>
        )}
      </div>
      {criando && (
        <form onSubmit={salvar} className="card adm-cartao-corpo">
          <h2>Nova promoção</h2>
          <p className="adm-texto">Começa assim que você criar. O cliente digita o código na Stripe.</p>
          <fieldset disabled={pendente} className="adm-grupo adm-duas-colunas">
            <label className="adm-campo">
              Nome interno
              <input className="input" name="nome" maxLength={100} required />
            </label>
            <label className="adm-campo">
              Plano
              <select className="input" name="plano">
                {Object.entries(NOME_DO_PLANO).map(([id, nome]) => (
                  <option key={id} value={id}>
                    {nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="adm-campo">
              Tipo de desconto
              <select className="input" name="tipo">
                <option value="percentual">Percentual (%)</option>
                <option value="reais">Valor em reais (R$)</option>
              </select>
            </label>
            <label className="adm-campo">
              Desconto
              <input className="input" name="desconto" inputMode="decimal" required />
            </label>
            <label className="adm-campo">
              Duração do desconto
              <select className="input" name="duracao" onChange={(e) => repetir(e.target.value === "repeating")}>
                <option value="once">Primeira cobrança</option>
                <option value="repeating">Por vários meses</option>
                <option value="forever">Enquanto durar a assinatura</option>
              </select>
            </label>
            {meses && (
              <label className="adm-campo">
                Meses de desconto
                <input className="input" name="meses" type="number" min={1} max={36} required />
              </label>
            )}
            <label className="adm-campo">
              Último dia para usar (São Paulo)
              <input className="input" type="date" name="fim" min={hoje} max={limite} required />
            </label>
            <label className="adm-campo">
              Código opcional
              <input
                className="input"
                name="codigo"
                placeholder="Gerar automaticamente"
                minLength={4}
                maxLength={30}
              />
            </label>
            <label className="adm-campo">
              Máximo de resgates
              <input
                className="input"
                name="max_resgates"
                type="number"
                min={1}
                max={1000000}
                placeholder="Sem limite"
              />
            </label>
            <label className="adm-linha-pequena">
              <input name="exibir" type="checkbox" />
              Exibir código na tela de Assinatura
            </label>
          </fieldset>
          {erro && <p role="alert">{erro}</p>}
          <div className="adm-botoes">
            <button
              type="button"
              disabled={pendente}
              className="btn btn-ghost"
              onClick={() => {
                criar(false);
                repetir(false);
                falhou("");
              }}
            >
              Cancelar
            </button>
            <button disabled={pendente} className="btn btn-primary">
              {pendente ? "Criando…" : "Criar promoção"}
            </button>
          </div>
        </form>
      )}
      {mensagem && <p role="status">{mensagem}</p>}
      {!itens.length && <p>Nenhuma promoção nesta página.</p>}
      {itens.map((p) => (
        <article className="card adm-cartao-corpo" key={p.id}>
          <div className="adm-barra">
            <h3>{p.nome}</h3>
            <span className="selo">{p.situacao}</span>
          </div>
          <div className="adm-linha">
            <code className="adm-codigo">{p.codigo}</code>
            <strong>
              {NOME_DO_PLANO[p.plano]} · {p.desconto}
            </strong>
          </div>
          <p className="adm-texto">
            Validade até {formatarDataHora(p.fim)} (São Paulo) ·{" "}
            {p.exibir_nos_precos ? "Com divulgação" : "Sem divulgação"}
          </p>
          <p className="adm-texto">
            Resgates {p.resgates ?? "indisponíveis"}
            {p.max_resgates !== null && ` de ${p.max_resgates}`}
          </p>
          <p className="adm-nota">
            Criada por {p.operador} em {formatarDataHora(p.criada_em)}
            {p.encerrada_em && ` · Encerrada por ${p.encerrada_por} em ${formatarDataHora(p.encerrada_em)}`}
          </p>
          {p.situacao === "vigente" && !criando && (
            <div>
              {encerrando !== p.id ? (
                <button
                  className="btn btn-secondary"
                  disabled={pendente}
                  onClick={() => {
                    confirmar(p.id);
                    falhou("");
                    informar("");
                  }}
                >
                  Encerrar promoção
                </button>
              ) : (
                <>
                  <p>Encerrar {p.codigo}? Quem já assinou mantém o desconto.</p>
                  {erro && <p role="alert">{erro}</p>}
                  <div className="adm-linha">
                    <button className="btn btn-ghost" disabled={pendente} onClick={() => confirmar(undefined)}>
                      Cancelar
                    </button>
                    <button className="btn btn-primary" disabled={pendente} onClick={() => encerrar(p.id)}>
                      {pendente ? "Encerrando…" : "Confirmar encerramento"}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </article>
      ))}
    </>
  );
}
