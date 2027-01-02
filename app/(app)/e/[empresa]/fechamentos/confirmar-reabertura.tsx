"use client";

import { useEffect, useId, useState } from "react";
import { MensagemErro } from "../../../../(auth)/_compartilhado/mensagem-erro";
import { formatarDataHora, formatarInteiro } from "../dashboard/resumo";
import { BotaoFecharJanela, ModalDaTela } from "../empresas/modal-da-tela";
import type { MesDeFechamento } from "./fechamento";
import { listarLinksDoRelatorio } from "./links";

/**
 * A janela do "Reabrir": diz o que fica e o que sai do ar antes de reabrir. O backend revoga de vez os links daquele fechamento,
 * e fechar de novo não os traz de volta. Eles são lidos na hora, e não do cartão do link: outra pessoa pode ter
 * criado um com esta tela aberta.
 */
export function ConfirmarReabertura({ mes, enviando, erro, aoFechar, aoConfirmar }: {
  mes: MesDeFechamento;
  enviando: boolean;
  erro: string | null;
  aoFechar: () => void;
  aoConfirmar: () => void;
}) {
  const idErro = useId();
  // quantos estão no ar: undefined enquanto confere, null se não deu para saber
  const [links, setLinks] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    listarLinksDoRelatorio(mes.chave)
      // 401, 403 e 404 (backend sem a rota) não têm link para mostrar, como no cartão do link
      .then((r) => (r.ok ? r.dados.filter((link) => link.ativo).length : [401, 403, 404].includes(r.status) ? 0 : null))
      .catch(() => null)
      .then((quantos) => vivo && setLinks(quantos));
    return () => {
      vivo = false;
    };
  }, [mes.chave]);
  const fechamento = mes.fechamento;

  return (
    <ModalDaTela titulo={`Reabrir ${mes.nome.toLowerCase()} de ${mes.ano}?`} aoFechar={aoFechar} ocupado={enviando}>
      <p className="dialog-body">O mês volta a aceitar conferência, justificativa e nova versão do sistema.</p>
      {fechamento && (
        <p className="dialog-body">
          {`O registro do fechamento (${formatarDataHora(fechamento.fechadoEm)}, por ${fechamento.fechadoPor}) continua no painel${
            fechamento.ressalva ? " com a ressalva" : ""
          }, mas o PDF do relatório só volta quando você fechar o mês de novo.`}
        </p>
      )}
      {links !== 0 && (
        <p role="status" className="dialog-body">
          {textoDosLinks(links)}
        </p>
      )}
      {erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
      <div className="dialog-actions">
        {/* o primeiro botão recebe o foco: um Enter distraído deixa o mês fechado */}
        <BotaoFecharJanela aoFechar={aoFechar} className="btn btn-secondary" disabled={enviando}>
          Cancelar
        </BotaoFecharJanela>
        <button type="button" className="btn btn-primary" disabled={enviando || links === undefined} onClick={aoConfirmar}>
          {enviando ? "Reabrindo…" : `Reabrir ${mes.nome.toLowerCase()}`}
        </button>
      </div>
    </ModalDaTela>
  );
}

function textoDosLinks(links: number | null | undefined): string {
  if (links === undefined) return "Conferindo se há link para o cliente no ar…";
  if (links === null) {
    return "Não deu para conferir se há link para o cliente no ar. Se houver, ele deixa de funcionar, e fechar de novo não o traz de volta.";
  }
  return links === 1
    ? "Há 1 link para o cliente no ar. Ele deixa de funcionar agora, e fechar de novo não o traz de volta: quem recebeu vai precisar de outro."
    : `Há ${formatarInteiro(links)} links para o cliente no ar. Eles deixam de funcionar agora, e fechar de novo não os traz de volta: quem recebeu vai precisar de outro.`;
}
