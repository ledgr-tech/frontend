"use client";

import { useEffect, useRef, useState } from "react";
import { MensagemErro } from "../../../../(auth)/_compartilhado/mensagem-erro";
import { formatarDataHora } from "../dashboard/resumo";
import { criarLinkDoRelatorio, listarLinksDoRelatorio, revogarLinkDoRelatorio, type LinkDoRelatorio } from "./links";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { useEmpresaAtiva } from "@/lib/empresa-ativa";
import { useRoteador } from "@/lib/roteador";
import { useContaInativa } from "../conta";
import { tituloDaCompetencia } from "./fechamento";

type Estado = { situacao: "carregando" | "sem-rota" | "falhou" } | { situacao: "pronto"; links: LinkDoRelatorio[] };

const VALIDADES = [7, 30, 90];
const MAXIMO_ATIVOS = 5;

const dia = (iso: string) => formatarDataHora(iso).slice(0, 10);

/**
 * "Link para o cliente" no passo do relatório (#229, opção B do 28/10): o cliente do escritório abre o
 * relatório no navegador, sem conta. Escolhe-se a validade (7, 30 ou 90 dias; o backend aceita de 1 a 90) e
 * gera-se o link. O endereço completo só existe na criação (o backend guarda o hash do token), então fica em
 * destaque até ser copiado; depois, a tabela mostra só o prefixo, a validade e os acessos. Só para quem fecha
 * o mês, e some se o backend ainda não tem a rota. Com a flag desligada a listagem responde (para revogar o que
 * já existia) e só a criação dá 404: o primeiro "Gerar link" mostra o texto do backend e avisa a mesa
 * (`aoFicarSemCriacao`); daí em diante (`semCriacao`) o cartão some, ou fica só com os links ativos para revogar.
 */
export function LinkPublico({
  competencia,
  semCriacao = false,
  aoFicarSemCriacao,
  aoMesReaberto,
}: {
  competencia: string;
  semCriacao?: boolean;
  aoFicarSemCriacao?: () => void;
  aoMesReaberto?: (mensagem: string) => void;
}) {
  const router = useRoteador();
  const inativa = useContaInativa();
  // a razão social, como no relatório que o cliente abre: o nome da tela pode ser um apelido do escritório. A de alguns
  // MEIs termina no CPF da pessoa, que não vai na mensagem
  const empresa = useEmpresaAtiva()?.razaoSocial.replace(/[\s-]*\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/, "");
  const [estado, setEstado] = useState<Estado>({ situacao: "carregando" });
  const [validade, setValidade] = useState(30);
  const [endereco, setEndereco] = useState<{ id: string; url: string; expiraEm: string } | null>(null);
  const [copiado, setCopiado] = useState<"link" | "mensagem" | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [tentando, setTentando] = useState(false);
  const cartao = useRef<HTMLDivElement>(null);
  const trava = useRef(false);

  useEffect(() => {
    let vivo = true;
    listarLinksDoRelatorio(competencia)
      // 404 é o backend sem a rota, 403 o papel e 401 a sessão: tentar de novo não adianta, e o cartão não aparece
      .then((r) => vivo && setEstado(r.ok ? { situacao: "pronto", links: r.dados } : { situacao: [401, 403, 404].includes(r.status) ? "sem-rota" : "falhou" }))
      .catch(() => vivo && setEstado({ situacao: "falhou" }))
      .finally(() => vivo && setTentando(false));
    return () => {
      vivo = false;
    };
  }, [competencia, tentativa]);
  // o "Tentar de novo" focado sai da tela quando dá certo: o foco vai ao cartão, se a pessoa não foi para outro lugar
  useEffect(() => {
    if (tentativa > 0 && estado.situacao === "pronto" && document.activeElement === document.body) cartao.current?.focus();
  }, [tentativa, estado.situacao]);

  if (estado.situacao === "falhou") {
    return (
      <p className="mes-aviso">
        <span role="status">{tentando ? "Carregando…" : "Não foi possível carregar o link para o cliente."}</span>{" "}
        <button
          type="button"
          className="btn btn-secondary"
          // aria-disabled, e não disabled: desligado, o botão perderia o foco se a nova tentativa também falhar
          aria-disabled={tentando}
          onClick={() => {
            if (tentando) return;
            setTentando(true);
            setTentativa((n) => n + 1);
          }}
        >
          Tentar de novo
        </button>
      </p>
    );
  }
  if (estado.situacao !== "pronto") return null;
  const ativos = estado.links.filter((link) => link.ativo);
  if (semCriacao && ativos.length === 0 && !erro) return null;
  const noLimite = ativos.length >= MAXIMO_ATIVOS;

  /** Uma chamada por vez: a trava fecha antes do primeiro await. */
  async function executar(trabalho: () => Promise<string | null>) {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    setErro(null);
    try {
      const falha = await trabalho();
      if (falha) setErro(falha);
    } catch {
      setErro(SEM_SERVIDOR);
    } finally {
      trava.current = false;
      setOcupado(false);
    }
  }

  const gerar = () =>
    executar(async () => {
      const r = await criarLinkDoRelatorio(competencia, validade, window.location.origin);
      if (!r.ok) {
        if (r.status === 404 && r.motivo === "mes-reaberto") {
          // o cartão sai após a releitura: a mesa conserva o aviso no painel do mês
          aoMesReaberto?.(r.erro);
          router.refresh();
          return aoMesReaberto ? null : r.erro;
        }
        if (r.status === 404) aoFicarSemCriacao?.();
        return r.erro;
      }
      setEndereco({ id: r.dados.link.id, url: r.dados.endereco, expiraEm: r.dados.link.expiraEm });
      setCopiado(null);
      setEstado((atual) => (atual.situacao === "pronto" ? { situacao: "pronto", links: [r.dados.link, ...atual.links] } : atual));
      return null;
    });

  async function copiar(oque: "link" | "mensagem") {
    if (!endereco) return;
    const mensagem = [
      `Olá! O relatório da conciliação bancária de ${tituloDaCompetencia(competencia).toLowerCase()}${empresa ? ` da empresa ${empresa}` : ""} está pronto.`,
      `Abra pelo link, sem conta nem senha:\n${endereco.url}`,
      // com a hora: o link vence na hora em que foi gerado, não no fim do dia
      `O link é válido até ${formatarDataHora(endereco.expiraEm).replace(" ", " às ")}.`,
    ].join("\n\n");
    try {
      await navigator.clipboard.writeText(oque === "link" ? endereco.url : mensagem);
      setCopiado(oque);
      setErro(null);
    } catch {
      setErro("Não foi possível copiar. Selecione o endereço e copie à mão.");
    }
  }

  const revogar = (id: string) =>
    executar(async () => {
      const r = await revogarLinkDoRelatorio(competencia, id);
      if (!r.ok) return r.erro;
      setConfirmando(null);
      setEndereco((atual) => (atual?.id === id ? null : atual));
      setEstado((atual) =>
        atual.situacao === "pronto"
          ? { situacao: "pronto", links: atual.links.map((link) => (link.id === id ? { ...link, ativo: false } : link)) }
          : atual,
      );
      return null;
    });

  return (
    <div ref={cartao} tabIndex={-1} className="card fech-link-cliente" style={{ padding: "16px 18px", display: "grid", gap: 12, marginTop: 8 }} role="group" aria-labelledby={`link-${competencia}`}>
      <div>
        <strong id={`link-${competencia}`}>Link para o cliente</strong>
        <div className="fech-passo-texto">O cliente abre o relatório no navegador, sem conta. Você revoga quando quiser.</div>
      </div>

      {!semCriacao && (
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <span className="fech-passo-texto">Validade</span>
        <div className="pills segmentado" role="group" aria-label="Validade do link">
          {VALIDADES.map((dias) => (
            <button key={dias} type="button" className="pill" aria-pressed={validade === dias} onClick={() => setValidade(dias)}>
              {`${dias} dias`}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-secondary" onClick={gerar} disabled={ocupado || noLimite || inativa}>
          Gerar link
        </button>
        {noLimite && <span className="fech-passo-texto">{`O limite é de ${MAXIMO_ATIVOS} links ativos: revogue um para gerar outro.`}</span>}
      </div>
      )}

      {endereco && (
        <div role="status" className="api-token">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <input className="input" readOnly value={endereco.url} aria-label="Link público do relatório" style={{ flex: "1 1 100%" }} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn-primary" onClick={() => copiar("link")}>
              {copiado === "link" ? "Link copiado" : "Copiar link"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => copiar("mensagem")}>
              {copiado === "mensagem" ? "Mensagem copiada" : "Copiar mensagem para o cliente"}
            </button>
          </div>
          <span className="fech-passo-texto">Este endereço não aparece de novo: copie agora.</span>
        </div>
      )}

      {ativos.length > 0 && (
        <div className="fech-link-lista">
          <table className="table" aria-label="Links ativos">
            <thead>
              <tr>
                <th scope="col">Link</th>
                <th scope="col">Válido até</th>
                <th scope="col" className="rel-num">
                  Acessos
                </th>
                <th scope="col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {ativos.map((link) => (
                <tr key={link.id}>
                  <td>
                    {`${link.prefixo}…`}
                    <div style={{ fontSize: 12.5, opacity: 0.65 }}>
                      {link.ultimoAcessoEm ? `último acesso em ${dia(link.ultimoAcessoEm)}` : `criado por ${link.criadoPor}`}
                    </div>
                  </td>
                  <td>{dia(link.expiraEm)}</td>
                  <td className="rel-num">{link.acessos}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {confirmando === link.id ? (
                      <>
                        <button type="button" className="btn btn-secondary" onClick={() => revogar(link.id)} disabled={ocupado}>
                          Confirmar revogação
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={() => setConfirmando(null)}>
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <button type="button" className="btn btn-ghost" aria-label={`Revogar o link ${link.prefixo}`} onClick={() => setConfirmando(link.id)}>
                        Revogar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {erro && <MensagemErro id={`erro-link-${competencia}`}>{erro}</MensagemErro>}
    </div>
  );
}
