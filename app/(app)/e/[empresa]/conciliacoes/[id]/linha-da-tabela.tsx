"use client";

import { memo } from "react";
import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";
import { chaveDaLinha } from "@/lib/rodadas";
import { estaResolvida, statusDaLinha } from "../../dashboard/resumo";
import { continuaDivergindo, rotuloComDecisao, seloDaLinha, situacaoDaLinha, tomDaLinha } from "./situacao";
import { ladosDaLinha } from "./cartao-lancamento";
import { CirculoDeConferir } from "./circulo-de-conferir";
import { podeSelecionar } from "./selecao";
import { type AcoesDaTabela } from "./usar-tabela";
import { FOCO_DO_PONTEIRO_MS, temHover, emCartao } from "./cabecalho-e-textos";

export const LinhaDaTabela = memo(function LinhaDaTabela({
  linha, lote, loteAberto, marcada, focada, fixa, comDica, idCartao, painel, podeDecidir, rodadaDasLinhas, acoes,
}: {
  linha: LinhaComparacao;
  lote: { ponta: LinhaComparacao; membros: LinhaComparacao[] } | undefined;
  loteAberto: boolean;
  marcada: boolean;
  focada: boolean;
  fixa: boolean;
  comDica: boolean;
  idCartao: string;
  painel: boolean;
  podeDecidir: boolean;
  rodadaDasLinhas: number;
  acoes: React.RefObject<AcoesDaTabela>;
}) {
  const idDoGrupo = linha.grupoId ? `${idCartao}-grupo-${linha.grupoId}` : undefined;
  const status = statusDaLinha(linha);
  const situacao = situacaoDaLinha(linha, rodadaDasLinhas);
  // conferida ou justificada, a linha sai da cor da categoria: alguém já cuidou dela
  const tom = tomDaLinha(linha, rodadaDasLinhas);
  const { banco, sistema } = ladosDaLinha(linha);
  // o cartão só nas linhas que pedem revisão, como na landing: nas batidas seria ruído
  const comCartao = !estaResolvida(linha.status);
  // o campo errado fica vermelho, para o olho achar de longe tudo o que falta
  // resolver: a data na "Data diverge", o valor no resto (o valor que diverge, o
  // que falta do outro lado, a duplicidade, a tarifa). A justificada e a conferida
  // já têm alguém cuidando delas e ficam sem.
  const campoErrado =
    situacao === "a_conferir" ? (linha.status === "divergente_data" ? "data" : "valor") : null;
  const diverge = (campo: "valor" | "data") => (campoErrado === campo ? "true" : undefined);
  // e o texto dele vai numa marca, com fundo, que acende mais com o ponteiro na linha
  const marcar = (campo: "valor" | "data", texto: string) =>
    diverge(campo) ? <span className="marca-diverge">{texto}</span> : texto;
  // a descrição fica numa linha só (globals.css); o texto inteiro vem na dica do
  // navegador, menos onde o cartão abre, que já traz as duas inteiras
  const dica = (descricao: string) => (painel || !comCartao ? descricao : undefined);
  // o cartão sai do selo do status, centrado nele: é o veredito que ele explica
  const abrirCartao = (tr: Element) => {
    acoes.current.cancelarFechamento();
    acoes.current.setCartao({
      linha,
      ancora: (tr.querySelector(".celula-status .selo") ?? tr.querySelector(".celula-status") ?? tr).getBoundingClientRect(),
    });
  };
  const focar = (alvo: LinhaComparacao) => acoes.current.focar(alvo);
  const fixar = (alvo: LinhaComparacao) => acoes.current.fixar(alvo);
  const fecharCartao = () =>
    acoes.current.setCartao((atual) => (atual?.linha.id === linha.id ? null : atual));
  const fecharCartaoDepois = () => acoes.current.agendarFechamento(fecharCartao);
  // botão de verdade: a linha inteira com onClick não era alcançável por
  // teclado. Fica na descrição do banco; sem lançamento no banco, na do sistema.
  const abrir = (descricao: string, alvo: LinhaComparacao = linha) => (
    <button
      type="button"
      className="celula-abrir"
      title={dica(descricao)}
      aria-describedby={comDica ? idCartao : undefined}
      // com o painel, um clique na descrição só escolhe a linha (como na tabela: um clique
      // escolhe, dois abrem); a janela da linha fica para as telas sem margem
      onClick={() => {
        if (painel) {
          fixar(alvo);
          return;
        }
        acoes.current.setCartao(null);
        acoes.current.setChaveAberta(chaveDaLinha(alvo));
      }}
      onFocus={(evento) => {
        // o cartão no foco é do teclado. No toque, o foco chega antes do clique e o cartão abria
        // por cima da descrição (nos cartões do celular o selo fica logo abaixo dela): o dedo
        // soltava em cima do cartão, o clique não chegava ao botão e a janela só abria no segundo toque
        // ponytail: um segundo de janela cobre o toque demorado; :focus-visible faria o mesmo sem
        // relógio, mas o jsdom dos testes não separa teclado de ponteiro
        const porPonteiro = performance.now() - acoes.current.ponteiroEm.current < FOCO_DO_PONTEIRO_MS;
        if (painel) focar(alvo);
        else if (comCartao && !porPonteiro) abrirCartao(evento.currentTarget.closest("tr")!);
      }}
      onBlur={painel ? undefined : fecharCartao}
      onKeyDown={(evento) => evento.key === "Escape" && fecharCartao()}
    >
      {descricao}
    </button>
  );
  // um lote conciliado por soma é uma linha só: a ponta única de um lado e, do outro, o resumo dos
  // lançamentos que a somam; abrir o resumo mostra cada um deles logo abaixo
  const ehPonta = lote?.ponta === linha;
  const pontaNoBanco = lote ? lote.ponta.valorBanco !== null : false;
  const celulasDe = (l: LinhaComparacao, lado: "banco" | "sistema") => {
    const dados = ladosDaLinha(l)[lado];
    if (!dados) return null;
    const folha = lado === "banco" ? "folha-banco" : "folha-sistema";
    const valor = lado === "banco" ? l.valorBanco : l.valorSistema;
    const rotulo = lado === "banco" ? ["Data", "Descrição", "Banco"] : ["Data no sistema", "Descrição no sistema", "Sistema"];
    return (
      <>
        <td role="cell" data-rotulo={rotulo[0]} className={`dash-celula-fraca ${folha}`}>{dados.data}</td>
        <td role="cell" data-rotulo={rotulo[1]} data-destaque="true" className={`${folha} celula-descricao`} title={dica(dados.descricao)}>
          {abrir(dados.descricao, l)}
        </td>
        <td role="cell" data-rotulo={rotulo[2]} className={`dash-valor-celula ${folha}`}>
          {valor !== null ? formatarMoeda(valor) : "—"}
        </td>
      </>
    );
  };
  // o outro lado da ponta: quantos lançamentos somam e o total, com o botão que abre a lista
  const resumoDoLote = (lado: "banco" | "sistema") => {
    if (!lote || !linha.grupoId) return null;
    const grupoId = linha.grupoId;
    const quantos = lote.membros.length;
    return (
      <td role="cell" colSpan={3} data-rotulo={lado === "banco" ? "Banco" : "Sistema"} className={lado === "banco" ? "folha-banco" : "folha-sistema"}>
        <button
          type="button"
          id={idDoGrupo}
          className="lote-resumo"
          title={`${quantos} lançamentos ${lado === "banco" ? "do banco" : "do sistema"} somam ${formatarMoeda(Math.abs(lote.ponta.valorBanco ?? lote.ponta.valorSistema ?? 0))}${lote.membros[0]?.grupo?.maiorDesvioDias ? ` · até ${lote.membros[0].grupo.maiorDesvioDias} dia(s) de diferença` : ""}`}
          aria-expanded={loteAberto}
          onClick={() =>
            acoes.current.setLotesFechados((atual) => {
              const proximo = new Set(atual);
              if (!proximo.delete(grupoId)) proximo.add(grupoId);
              return proximo;
            })
          }
        >
          <span className="lote-resumo-seta" aria-hidden="true">{loteAberto ? "▾" : "▸"}</span>
          <span className="lote-resumo-texto">{quantos} lançamentos somados</span>
          <span className="lote-resumo-acao">{loteAberto ? "Recolher" : "Ver lançamentos"}</span>
        </button>
      </td>
    );
  };
  return (
    <>
    {lote && !ehPonta ? (
      loteAberto && (
        <tr role="row" data-tom={tom} data-situacao={situacao} data-lote-membro="" data-chave-linha={chaveDaLinha(linha)}>
          <td role="cell" className="celula-selecao" />
          {pontaNoBanco ? <td role="cell" colSpan={3} className="folha-banco" /> : celulasDe(linha, "banco")}
          <td role="cell" data-rotulo="Status" className="celula-status" />
          {pontaNoBanco ? celulasDe(linha, "sistema") : <td role="cell" colSpan={3} className="folha-sistema" />}
          {podeDecidir && <td role="cell" className="celula-conferir" />}
        </tr>
      )
    ) : (
    /* o tom do status pinta o hover: a linha acende na cor do veredito dela */
    <tr
      role="row"
      data-tom={tom}
      data-situacao={situacao}
      data-chave-linha={chaveDaLinha(linha)}
      data-foco={focada ? "" : undefined}
      data-fixo={fixa ? "" : undefined}
      onMouseEnter={
        painel
          ? () => focar(linha)
          : comCartao
            ? (evento) => temHover() && !emCartao(evento.currentTarget) && abrirCartao(evento.currentTarget)
            : undefined
      }
      onMouseLeave={painel ? undefined : comCartao ? fecharCartaoDepois : undefined}
      onClick={
        painel
          ? (evento) => {
              if ((evento.target as Element).closest("button, a, input")) return;
              fixar(linha);
            }
          : undefined
      }
      // atalho para o detalhe inteiro; o círculo de conferir e a descrição (que abre o
      // espia, e trata o segundo clique lá) ficam com os cliques deles; com o painel a
      // descrição não abre a janela, então o duplo clique nela também leva ao detalhe
      onDoubleClick={(evento) => {
        if ((evento.target as Element).closest(painel ? "button:not(.celula-abrir), a, input" : "button, a, input")) return;
        // o duplo clique do navegador seleciona a palavra; ela ficaria azul atrás do painel
        window.getSelection()?.removeAllRanges();
        acoes.current.setCartao(null);
        acoes.current.detalhe(linha.id);
      }}
    >
      <td role="cell" className="celula-selecao">
        {podeSelecionar(linha) && (
          <input
            type="checkbox"
            aria-label={`Selecionar: ${linha.data} ${linha.descricao}`}
            checked={marcada}
            onChange={() => acoes.current.alternarSelecao(chaveDaLinha(linha))}
          />
        )}
      </td>
      {banco ? (
        <>
          <td
            role="cell"
            data-rotulo="Data"
            data-diverge={diverge("data")}
            className="dash-celula-fraca folha-banco"
          >
            {marcar("data", banco.data)}
          </td>
          <td
            role="cell"
            data-rotulo="Descrição"
            data-destaque="true"
            className="folha-banco celula-descricao"
            title={dica(banco.descricao)}
          >
            {abrir(banco.descricao)}
          </td>
          <td
            role="cell"
            data-rotulo="Banco"
            data-diverge={diverge("valor")}
            className="dash-valor-celula folha-banco"
          >
            {linha.valorBanco !== null ? marcar("valor", formatarMoeda(linha.valorBanco)) : "—"}
          </td>
        </>
      ) : ehPonta ? (
        resumoDoLote("banco")
      ) : (
        // uma célula só no lugar de três traços: a folha diz que falta, não que está em branco
        <td role="cell" colSpan={3} data-rotulo="Banco" className="folha-banco folha-vazia">
          <span className="folha-vazia-marca">sem lançamento no banco</span>
        </td>
      )}
      {/* o nome curto cabe no eixo; o inteiro fica para o leitor de tela. Todo status leva
          o selo na cor dele, o Conciliado em verde (a pedido de clientes: acham mais fácil) */}
      <td role="cell" data-rotulo="Status" className="celula-status">
        <span className={`selo selo-${tom}`} aria-hidden="true">
          {seloDaLinha(linha, rodadaDasLinhas).rotulo}
        </span>
        <span className="sr-only">
          {situacao === "aguardando"
            ? `${status.rotulo} · ${linha.decisao?.tipo === "valor_do_banco_aceito" ? "valor do banco aceito" : "justificada"}, aguardando aprovação`
            : rotuloComDecisao(status.rotulo, situacao)}
        </span>
      </td>
      {sistema ? (
        <>
          <td
            role="cell"
            data-rotulo="Data no sistema"
            data-diverge={diverge("data")}
            className="dash-celula-fraca folha-sistema"
          >
            {marcar("data", sistema.data)}
          </td>
          <td
            role="cell"
            data-rotulo="Descrição no sistema"
            data-destaque={banco ? undefined : "true"}
            className="folha-sistema celula-descricao"
            title={dica(sistema.descricao)}
          >
            {banco ? <span className="celula-texto">{sistema.descricao}</span> : abrir(sistema.descricao)}
          </td>
          <td
            role="cell"
            data-rotulo="Sistema"
            data-diverge={diverge("valor")}
            className="dash-valor-celula folha-sistema"
          >
            {linha.valorSistema !== null ? marcar("valor", formatarMoeda(linha.valorSistema)) : "—"}
          </td>
        </>
      ) : ehPonta ? (
        resumoDoLote("sistema")
      ) : (
        <td role="cell" colSpan={3} data-rotulo="Sistema" className="folha-sistema folha-vazia">
          <span className="folha-vazia-marca">sem lançamento no sistema</span>
        </td>
      )}
      {podeDecidir && (
        <td role="cell" data-rotulo="Visto" className="celula-conferir">
          {(situacao === "a_conferir" || situacao === "conferida") && (
            <CirculoDeConferir
              linha={linha}
              conferida={situacao === "conferida"}
              voltou={continuaDivergindo(linha, rodadaDasLinhas)}
              onConferir={() => acoes.current.conferir(linha)}
            />
          )}
        </td>
      )}
    </tr>
    )}
    </>
  );
});
