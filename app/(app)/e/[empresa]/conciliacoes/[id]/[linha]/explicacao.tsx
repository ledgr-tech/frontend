"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import { InkHover } from "@/app/efeitos-do-app";
import { SeloIa } from "../../../selo-ia";
import { explicarDivergencia, type Explicacao, type Indisponibilidade } from "../../acoes";
import { ListaDeDetalhes, useDetalhesDaDivergencia } from "./detalhes-da-divergencia";
import { BotaoDeExplicar } from "../botao-de-explicar";
import { TextoDigitado } from "../texto-digitado";

// só no catch: a action nem chegou ao servidor (rede, ou deploy novo, que só recarregar resolve)
const FALHA = "Não foi possível pedir a explicação agora. Tente de novo em instantes ou recarregue a página.";

// "desabilitado" fica de fora de propósito: recurso desligado não é falha, e o
// texto do motor é a explicação daquele momento. O limite zera à meia-noite UTC.
const AVISO: Partial<Record<Indisponibilidade, string>> = {
  erro_provedor: "A explicação automática não respondeu agora; este é o texto padrão do Ledgr.",
  limite_diario:
    "O limite diário de explicações automáticas acabou (volta às 21h); este é o texto padrão do Ledgr.",
};

type Estado =
  | { etapa: "ocioso" }
  | { etapa: "explicando" }
  | { etapa: "pronta"; explicacao: Explicacao }
  | { etapa: "falhou"; erro: string; linhaMudou: boolean };

/**
 * O "O que provavelmente aconteceu" de uma divergência com dado do backend.
 *
 * A explicação só é pedida no clique: cada geração pode custar e há limite
 * diário por empresa. O texto chega puro e é mostrado como texto — é gerado a
 * partir de descrições que vêm de extrato de terceiro. Quando veio da IA, leva o
 * selo e o lembrete de que a decisão é de quem concilia; a IA só explica, nunca
 * muda o status da linha.
 */
export function ExplicacaoDaDivergencia({
  linhaId,
  voltarPara,
}: {
  linhaId: string;
  /** A conciliação desta linha, para quando a linha deixou de existir. */
  voltarPara: string;
}) {
  const router = useRoteador();
  const [estado, setEstado] = useState<Estado>({ etapa: "ocioso" });
  const [digitada, setDigitada] = useState(false);
  // os fatos calculados pelo backend (#196) abrem junto com a linha, sem custo; sem eles, é o texto de antes
  const fatos = useDetalhesDaDivergencia(linhaId);

  async function explicar() {
    setEstado({ etapa: "explicando" });
    try {
      const resposta = await explicarDivergencia(linhaId);
      if (resposta.ok) {
        setEstado({ etapa: "pronta", explicacao: resposta.dados });
        return;
      }
      if (resposta.status === 401) {
        router.push("/login");
        return;
      }
      setEstado({ etapa: "falhou", erro: resposta.erro, linhaMudou: resposta.status === 404 });
    } catch {
      setEstado({ etapa: "falhou", erro: FALHA, linhaMudou: false });
    }
  }

  const pronta = estado.etapa === "pronta" ? estado.explicacao : null;
  const aviso = pronta?.indisponibilidade ? AVISO[pronta.indisponibilidade] : undefined;

  return (
    <div className="det-causa">
      <InkHover style={{ flex: "none" }}>
        <Image
          // a key troca a imagem com um esmaecer, em vez de pular de um mascote para o outro
          key={pronta ? "explicando" : "lupa"}
          className={pronta ? "det-causa-mascote explicacao-mascote-novo" : "det-causa-mascote"}
          // antes da explicação, o mascote investiga de lupa; com ela pronta, explica
          src={pronta ? "/mascotes/mascote-explicando.png" : "/mascotes/mascote-lupa.png"}
          alt={pronta ? "Mascote Ledgr explicando" : "Mascote Ledgr com a lupa"}
          width={pronta ? 1000 : 977}
          height={pronta ? 1000 : 1122}
          sizes="130px"
        />
      </InkHover>
      <div className="det-causa-corpo">
        <h2 className="rotulo rotulo-secao" style={{ margin: "0 0 8px" }}>O que provavelmente aconteceu</h2>

        {pronta ? (
          // a explicação pedida é digitada na tela; o resto esmaece depois que o texto termina
          <div className="explicacao-nova">
            {pronta.geradaPorIa && <SeloIa />}
            <p className="det-causa-texto">
              <TextoDigitado key={pronta.texto} texto={pronta.texto} aoTerminar={() => setDigitada(true)} />
            </p>
            <div className="explicacao-depois" data-esperando={digitada ? undefined : ""}>
              {/* os fatos do POST, ou os que já estavam na tela */}
              <ListaDeDetalhes detalhes={pronta.detalhes?.length ? pronta.detalhes : (fatos?.detalhes ?? [])} />
              {aviso && <p className="explicacao-aviso">{aviso}</p>}
            </div>
          </div>
        ) : (
          <>
            {fatos?.texto ? (
              <>
                <p className="det-causa-texto">{fatos.texto}</p>
                <ListaDeDetalhes detalhes={fatos.detalhes} />
              </>
            ) : (
              <p className="det-causa-texto">
                O Ledgr lê os dois lados desta linha e explica, em linguagem simples, por que ela não
                foi conciliada.
              </p>
            )}
            {/* onde o texto vai chegar, enquanto o Ledgr lê os extratos */}
            {estado.etapa === "explicando" && (
              <span className="comp-esqueleto explicacao-esqueleto" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
            {estado.etapa === "falhou" && (
              <p role="alert" className="explicacao-erro">
                {estado.erro}
              </p>
            )}
            <div className="explicacao-acoes">
              {estado.etapa === "falhou" && estado.linhaMudou ? (
                <Link href={voltarPara} className="btn btn-secondary">
                  Voltar para a conciliação
                </Link>
              ) : (
                <BotaoDeExplicar
                  explicando={estado.etapa === "explicando"}
                  falhou={estado.etapa === "falhou"}
                  onClick={() => void explicar()}
                />
              )}
              {estado.etapa === "explicando" && (
                <span role="status" className="explicacao-aviso">
                  Lendo os dois extratos. Pode levar alguns segundos.
                </span>
              )}
            </div>
            {/* o aviso fica no momento em que o dado sai, não só na Política */}
            <p className="explicacao-aviso">
              Ao conciliar, o Ledgr já explica as divergências; ao pedir aqui, dados resumidos desta linha
              são enviados à OpenAI.{" "}
              <Link href="/privacidade">Saiba mais</Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
