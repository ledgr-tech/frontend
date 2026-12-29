import { IconeOrigem } from "@/app/(app)/e/[empresa]/icone-origem";
import { Cena, Contagem } from "./cena";
import type { LinhaExtrato } from "./comparacao";

/**
 * Uma dor do fechamento à mão, aberta pelo número que a mostra (`numero`, com `unidade` menor ao
 * lado). Com `linha`, o círculo dela marca essa linha nas duas telas; sem, marca a escala do mês.
 * Com `contar`, o número conta do zero até ele quando a cena aparece.
 */
export type Dor = { rotulo: string; numero: string; unidade?: string; titulo: string; texto: string; linha?: string; contar?: number };

/** O número da dor; num valor em reais, o "R$" fica pequeno e o valor é o que aparece. */
function Numero({ dor }: { dor: Dor }) {
  if (dor.contar !== undefined) return <Contagem valor={dor.contar} />;
  if (!dor.numero.startsWith("R$ ")) return dor.numero;
  return (
    <>
      <span className="mao-moeda">R$</span> {dor.numero.slice(3)}
    </>
  );
}

function Marca({ numero }: { numero: number }) {
  return (
    <>
      <span className="mao-marca" aria-hidden="true">
        {numero}
      </span>
      <span className="sr-only">, dor {numero}</span>
    </>
  );
}

function Linha({ linha, valor, marca }: { linha: LinhaExtrato; valor: string | null; marca?: number }) {
  return (
    <li className="mao-linha" data-marcada={marca ? true : undefined}>
      <span className="mao-data">{linha.data}</span>
      <span className="mao-desc">{linha.desc}</span>
      <span className="mao-valor">{valor}</span>
      {marca ? <Marca numero={marca} /> : <span aria-hidden="true" />}
    </li>
  );
}

/**
 * O Cap. II da landing, só leitura: as duas telas de agosto como chegam à mão, sem as marcas do
 * Ledgr (como a Ramp mostra o jeito velho), com as linhas por trás de cada dor numeradas, e as dores
 * embaixo, uma por número (como o Pilot fala na voz de quem lê). Os números das dores saem dos
 * mesmos lançamentos (page.tsx): o site não diz um agosto e mostra outro.
 */
export function ConferenciaAMao({
  banco,
  sistema,
  total,
  dores,
}: {
  banco: LinhaExtrato[];
  sistema: LinhaExtrato[];
  /** quantos lançamentos o banco tem no mês do exemplo */
  total: number;
  dores: Dor[];
}) {
  const marcaDa = (desc: string) => {
    const i = dores.findIndex((dor) => dor.linha === desc);
    return i >= 0 ? i + 1 : undefined;
  };
  const marcaDaEscala = dores.findIndex((dor) => !dor.linha) + 1 || undefined;
  const resto = (total - banco.length).toLocaleString("pt-BR");

  return (
    // cada parte é uma cena: as folhas, cada dor e o fecho entram quando elas mesmas chegam à tela
    <div className="mao">
      <Cena as="figure" className="mao-folhas" margem="0px 0px -18% 0px">
        <figcaption className="sr-only">As duas telas de agosto como chegam à mão, com as linhas de cada dor numeradas</figcaption>
        <div className="mao-folha" data-folha="banco">
          <p className="mao-folha-nome" id="mao-banco">
            <IconeOrigem origem="banco" />
            Extrato do banco
          </p>
          <ul className="mao-linhas" aria-labelledby="mao-banco">
            {banco.map((linha) => (
              <Linha key={linha.desc} linha={linha} valor={linha.valorBanco} marca={marcaDa(linha.desc)} />
            ))}
            <li className="mao-linha mao-escala" data-marcada={marcaDaEscala ? true : undefined}>
              <span className="mao-reticencias">… mais {resto} lançamentos</span>
              {marcaDaEscala ? <Marca numero={marcaDaEscala} /> : <span aria-hidden="true" />}
            </li>
          </ul>
        </div>
        <div className="mao-folha" data-folha="sistema">
          <p className="mao-folha-nome" id="mao-sistema">
            <IconeOrigem origem="sistema" />
            Extrato do sistema
          </p>
          <ul className="mao-linhas" aria-labelledby="mao-sistema">
            {sistema.map((linha) => (
              <Linha key={linha.desc} linha={linha} valor={linha.valorSistema} marca={marcaDa(linha.desc)} />
            ))}
            <li className="mao-linha mao-escala" aria-hidden="true">
              <span className="mao-reticencias">…</span>
            </li>
          </ul>
        </div>
      </Cena>

      <ol className="mao-dores" aria-label="O que custa conferir à mão">
        {dores.map((dor, i) => (
          <Cena as="li" key={dor.titulo} className="mao-dor" margem="0px 0px -12% 0px">
            <div className="mao-dor-topo">
              <span className="mao-marca" aria-hidden="true">
                {i + 1}
              </span>
              <p className="mao-dor-rotulo">{dor.rotulo}</p>
            </div>
            <p className="mao-dor-numero numero-destaque">
              <Numero dor={dor} />
              {dor.unidade && <span className="mao-dor-unidade"> {dor.unidade}</span>}
            </p>
            <h3 className="mao-dor-titulo">{dor.titulo}</h3>
            <p className="mao-dor-texto">{dor.texto}</p>
          </Cena>
        ))}
      </ol>

      {/* o fecho ganha o gesto do hero: o traço dourado sob a frase e o grifo que estala */}
      <Cena className="mao-ponte" margem="0px 0px -12% 0px">
        <p>
          <em className="kin-sublinha">
            O Ledgr confere todas as linhas
            <span className="kin-traco" aria-hidden="true" />
          </em>{" "}
          e aponta <span className="kin-grifo">só as que não batem</span>, com o motivo.
        </p>
      </Cena>
    </div>
  );
}
