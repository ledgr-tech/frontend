import Link from "next/link";
import { notFound } from "next/navigation";
import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { cookies } from "next/headers";
import { formatarCnpj } from "@/lib/cnpj";
import { formatarDataBrasilia } from "../../(app)/e/[empresa]/dashboard/resumo";
import { buscarContas, listarContas } from "./acoes";
import { FalhaDoPainel } from "./falha";
import { NavDoAdmin, Paginacao } from "./navegacao";
import { enderecoDaLista } from "./cobranca";
import { UFS } from "@/lib/uf";
import { COOKIE_DA_BUSCA, ROTULO_DA_SITUACAO, SITUACOES, UF_NAO_INFORMADA, agoraEmMs, chaveDaSituacao, classeDoSelo, localDaConta, paginaPedida, prazoDoTeste, ultimaPagina } from "./situacao";

type Busca = { situacao?: string; ordem?: string; uf?: string; pagina?: string; com_busca?: string };

const FILTROS = [{ valor: "", rotulo: "Todas" }, ...SITUACOES.map((s) => ({ valor: s, rotulo: ROTULO_DA_SITUACAO[s] }))];

/**
 * As contas clientes (#222), no padrão da tela Empresas (opção B do 28/10): filtros de situação em abas,
 * busca por razão social, CNPJ ou e-mail do admin, e a tabela num cartão com a paginação no rodapé, 20 por
 * página. O formulário usa uma Server Action e funciona sem JS; a busca fica num cookie httpOnly de 15
 * minutos, só do /admin, e só vale com com_busca=1 na URL: links sem o marcador abrem a lista sem a busca
 * guardada, e o Voltar desfaz a busca. O botão Buscar vem primeiro no DOM para ser o que o Enter aciona.
 */
export default async function AdminPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const filtros = await searchParams;
  const busca = filtros.com_busca === "1" ? (await cookies()).get(COOKIE_DA_BUSCA)?.value ?? "" : "";
  const { situacao, ordem, uf } = filtros;
  const pagina = paginaPedida(filtros.pagina);
  const r = await listarContas({ busca, situacao: filtros.situacao, ordem: filtros.ordem, uf: filtros.uf, pagina });
  if (!r.ok && r.status === 401) await redirecionarNoApp("/login");
  // não é da equipe do Ledgr: a rota não existe para a pessoa
  if (!r.ok && (r.status === 403 || r.status === 404)) notFound();
  const endereco = (n: number) => enderecoDaLista("/admin", { situacao, ordem, uf, com_busca: busca ? "1" : undefined }, n);
  if (r.ok && pagina > ultimaPagina(r.dados.total)) await redirecionarNoApp(endereco(ultimaPagina(r.dados.total)));
  const agora = agoraEmMs();
  const situacaoAtual = filtros.situacao ?? "";

  return (
    <div>
      <NavDoAdmin atual="/admin" />
      <div className="dash-cabecalho">
        <div>
          <div className="det-kicker">Painel interno</div>
          <h1 className="tela-titulo">Contas</h1>
          {r.ok && <span className="vg-subtitulo tela-contexto">{`${r.dados.total} ${r.dados.total === 1 ? "conta cliente" : "contas clientes"}`}</span>}
        </div>
      </div>

      <form action={buscarContas} role="search" className="extratos-corpo adm-folga-topo">
        <div className="adm-barra">
          <div className="adm-linha adm-filtros-busca adm-filtros-largos">
            <input
              className="input adm-busca"
              type="search"
              name="busca"
              autoComplete="off"
              defaultValue={busca}
              placeholder="Razão social, CNPJ ou e-mail do admin"
              aria-label="Buscar conta"
            />
            <select className="input" name="ordem" defaultValue={filtros.ordem ?? ""} aria-label="Ordem">
              <option value="">Mais novas primeiro</option>
              <option value="teste_termina_em">Teste termina antes</option>
            </select>
            <select className="input" name="uf" defaultValue={filtros.uf ?? ""} aria-label="Estado">
              <option value="">Todos os estados</option>
              {UFS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
              <option value={UF_NAO_INFORMADA}>Não informado</option>
            </select>
            <button type="submit" name="situacao" value={situacaoAtual} className="btn btn-secondary">
              Buscar
            </button>
          </div>
          <div className="pills segmentado" role="group" aria-label="Situação">
            {FILTROS.map((f) => (
              <button key={f.valor} type="submit" name="situacao" value={f.valor} className="pill" aria-pressed={situacaoAtual === f.valor}>
                {f.rotulo}
              </button>
            ))}
          </div>
        </div>

        {!r.ok ? (
          <FalhaDoPainel oQue="as contas" falha={r} />
        ) : r.dados.itens.length === 0 ? (
          <p>Nenhuma conta encontrada.</p>
        ) : (
          <div className="card adm-cartao-tabela">
            <table className="table" aria-label="Contas clientes">
              <thead>
                <tr>
                  <th scope="col">Conta</th>
                  <th scope="col">Local</th>
                  <th scope="col">Plano</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Teste termina</th>
                  <th scope="col">Criada em</th>
                  <th scope="col">
                    <span className="sr-only">Abrir</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.dados.itens.map((c) => {
                  const chave = chaveDaSituacao(c);
                  return (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.razaoSocial}</strong>
                        <div className="adm-nota">{formatarCnpj(c.cnpj)}</div>
                      </td>
                      <td>{localDaConta(c)}</td>
                      <td>{c.plano ?? "—"}</td>
                      <td>
                        <span className={classeDoSelo(chave)}>{ROTULO_DA_SITUACAO[chave] ?? c.situacao}</span>
                      </td>
                      <td>
                        {c.testeTerminaEm ? (
                          <>
                            {formatarDataBrasilia(c.testeTerminaEm)} <span className="adm-apagado">{`· ${prazoDoTeste(c.testeTerminaEm, agora)}`}</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{formatarDataBrasilia(c.criadaEm)}</td>
                      <td className="adm-direita">
                        <Link prefetch={false} className="btn btn-ghost" href={`/admin/${c.id}`} aria-label={`Abrir ${c.razaoSocial}`}>
                          Abrir
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Paginacao
              pagina={pagina}
              offset={r.dados.offset}
              quantos={r.dados.itens.length}
              total={r.dados.total}
              nome="contas"
              endereco={endereco}
            />
          </div>
        )}
      </form>
    </div>
  );
}
