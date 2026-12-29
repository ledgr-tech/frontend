"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { useRoteador } from "@/lib/roteador";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { MensagemErro } from "../../../../(auth)/_compartilhado/mensagem-erro";
import { descartarExtrato, type ArquivoExtrato, type Resultado } from "../conciliacoes/acoes";
import { AvisoDeContaInativa, useContaInativa } from "../conta";
import { BotaoFecharJanela, ModalDaTela } from "../empresas/modal-da-tela";

const Avisar = createContext<(excluido: { nome: string }) => void>(() => {});

/**
 * "X foi excluído.", com o foco: o botão que o tinha saiu com o extrato. Fica em volta da tela, e não na galeria, que
 * também sai quando era o último extrato da empresa ou quando a releitura falha.
 */
export function AvisoDaExclusao({ children }: { children: ReactNode }) {
  // um objeto a cada exclusão: dois arquivos de mesmo nome dão dois avisos
  const [excluido, setExcluido] = useState<{ nome: string } | null>(null);
  const aviso = useRef<HTMLParagraphElement>(null);
  useEffect(() => aviso.current?.focus(), [excluido]);
  return (
    <Avisar.Provider value={setExcluido}>
      {excluido && (
        <p ref={aviso} role="status" tabIndex={-1} className="mes-aviso" style={{ marginTop: 28 }}>
          {excluido.nome} foi excluído.
        </p>
      )}
      {children}
    </Avisar.Provider>
  );
}

/**
 * Excluir um extrato enviado por engano, enquanto ele não entrou em nenhuma conciliação (`DELETE /extratos/{id}`).
 * Conciliado ou ainda em importação, o backend recusa (409), e o botão nem aparece. Todos os papéis o veem, porque
 * o backend não separa papel aqui: escondê-lo do analista seria uma regra que só existe na tela.
 */
export function ExcluirExtrato({ arquivo }: { arquivo: ArquivoExtrato }) {
  const router = useRoteador();
  const avisar = useContext(Avisar);
  const inativa = useContaInativa();
  const idErro = useId();
  const [aberta, setAberta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [relendo, reler] = useTransition();
  const [falha, setFalha] = useState<{ status: number; erro: string } | null>(null);

  if (arquivo.conciliado || arquivo.situacao === "pendente" || arquivo.situacao === "processando") return null;
  const ocupado = enviando || relendo;

  function fechar() {
    setAberta(false);
    setFalha(null);
    // recusado porque o extrato mudou (alguém o conciliou): só agora, senão a releitura levaria a janela com o motivo
    if (falha?.status === 409) router.refresh();
  }

  async function excluir() {
    setEnviando(true);
    setFalha(null);
    const resposta = await descartarExtrato(arquivo.id).catch((): Resultado<null> => ({ ok: false, status: 0, erro: SEM_SERVIDOR }));
    setEnviando(false);
    if (resposta.ok || resposta.status === 404) {
      // a janela fica em "Excluindo…" até a lista chegar sem ele: fechada antes, o excluído ainda estaria na tela
      reler(() => {
        router.refresh();
        setAberta(false);
        avisar({ nome: arquivo.nome });
      });
    } else if (resposta.status === 401) router.push("/login");
    else setFalha(resposta);
  }

  return (
    <>
      <div className="extrato-abrir">
        <button type="button" className="btn btn-ghost" aria-haspopup="dialog" disabled={inativa} onClick={() => setAberta(true)}>
          Excluir extrato
        </button>
        <AvisoDeContaInativa />
      </div>
      {aberta && (
        <ModalDaTela titulo="Excluir este extrato?" aoFechar={fechar} ocupado={ocupado}>
          <p className="dialog-body">
            <strong>{arquivo.nome}</strong> sai de Extratos com tudo o que o Ledgr leu dele
            {arquivo.arquivoOriginal && " e com o arquivo original guardado"}.
          </p>
          <p className="dialog-body">Não dá para desfazer. Se precisar dele depois, envie o arquivo de novo.</p>
          {falha && <MensagemErro id={idErro}>{falha.erro}</MensagemErro>}
          <div className="dialog-actions">
            {/* o primeiro botão recebe o foco: um Enter distraído não exclui */}
            <BotaoFecharJanela aoFechar={fechar} className="btn btn-secondary" disabled={ocupado}>
              Cancelar
            </BotaoFecharJanela>
            <button type="button" className="btn btn-perigo" disabled={ocupado} onClick={() => void excluir()}>
              {ocupado ? "Excluindo…" : "Excluir extrato"}
            </button>
          </div>
        </ModalDaTela>
      )}
    </>
  );
}
