"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, FileJson, ShieldCheck } from "lucide-react";
import { useAvisoAoSair } from "@/lib/aviso-ao-sair";
import { useRoteador } from "@/lib/roteador";
import { ARQUIVO_GRANDE_DEMAIS, TAMANHO_MAXIMO_UPLOAD_BYTES } from "@/lib/limite-de-upload";
import { MensagemErro } from "../../../../../../(auth)/_compartilhado/mensagem-erro";
import { ErrosImportacaoIa } from "./erros-importacao-ia";
import { PromptIa } from "./prompt-ia";
import { Guia, type Passo } from "../guia";
import { importarViaIa, type ErroDeCampo, type PromptDaIa } from "./acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { AvisoDeContaInativa, useContaInativa } from "../../../conta";

const PASSOS: Passo[] = [
  { titulo: "Copie o prompt", texto: "É o texto que ensina a IA a devolver o arquivo no formato do Ledgr." },
  { titulo: "Use na IA que você já tem", texto: "Cole o prompt no ChatGPT, no Claude ou em outra, e anexe o PDF do relatório." },
  { titulo: "Traga o arquivo e confira", texto: "Baixe o arquivo lancamentos.json que ela devolveu, envie aqui e revise as linhas antes de confirmar." },
];

function tamanho(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * O passo a passo da importação via IA (#224), no molde da Nova conciliação (versão D, 30/10): à
 * esquerda o prompt com "Copiar prompt", o arquivo que a IA devolveu numa folha em pé do sistema e,
 * quando o arquivo não passa, a tabela de erros (o backend manda até 50, sem eco da descrição); à
 * direita o painel com os três passos, que ganham o ✓ conforme a pessoa avança, e o "Importar e
 * conferir". Importação válida segue para a revisão, e nada entra no sistema antes de a pessoa confirmar.
 */
export function ImportarViaIa({ prompt }: { prompt: PromptDaIa }) {
  const roteador = useRoteador();
  const inativa = useContaInativa();
  const [copiado, setCopiado] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // só a falha do envio oferece "Tentar de novo": recusa na escolha não reenvia o arquivo anterior
  const [falhouEnvio, setFalhouEnvio] = useState(false);
  const [erros, setErros] = useState<ErroDeCampo[]>([]);
  // a lista para em 50: sem o total, quem corrige esses acha que acabou
  const [totalErros, setTotalErros] = useState(0);
  const trava = useRef(false);
  // quem saiu da tela durante a espera não é puxado de volta
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  useAvisoAoSair(arquivo !== null);
  // o limite vale já na escolha: o arquivo aparece, mas o botão não liga e o motivo fica ao lado dele
  const grandeDemais = arquivo !== null && arquivo.size > TAMANHO_MAXIMO_UPLOAD_BYTES;

  function escolher(escolhido: File | null) {
    setArquivo(escolhido);
    setErro(null);
    setErros([]);
    setFalhouEnvio(false);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (inativa || !arquivo || grandeDemais || trava.current) return;
    trava.current = true;
    setEnviando(true);
    setErro(null);
    setErros([]);
    setFalhouEnvio(false);
    let navegando = false;
    try {
      const dados = new FormData();
      dados.append("arquivo", arquivo);
      const r = await importarViaIa(dados);
      if (!r.ok) {
        // 401 é sessão expirada: de volta ao login, em vez de um texto na tela
        if (r.status === 401) {
          if (vivo.current) roteador.push("/login");
          return;
        }
        setErro(r.erro);
        setErros(r.erros);
        setTotalErros(r.totalErros);
        // no 504 o rascunho pode ter sido criado: reenviar abre outro, e o que ninguém confirmar vence sem entrar no mês
        setFalhouEnvio(r.erros.length === 0);
        return;
      }
      // a trava segue fechada até a revisão abrir: outro clique criaria um segundo rascunho
      navegando = true;
      if (vivo.current) roteador.push(`/conciliacoes/nova/ia/${r.dados.importacaoId}`);
    } catch {
      setErro(SEM_SERVIDOR);
      setFalhouEnvio(true);
    } finally {
      if (!navegando) {
        trava.current = false;
        setEnviando(false);
      }
    }
  }

  const comErros = erros.length > 0;
  // o recado mais novo vence o do tamanho: soltar um PDF por cima do arquivo grande diz por que o PDF não serve
  const aviso = comErros ? null : (erro ?? (grandeDemais ? ARQUIVO_GRANDE_DEMAIS : null));
  const titulo =
    comErros || grandeDemais ? "O arquivo tem problemas" : arquivo ? "Pronto para conferir" : copiado ? "Agora, a IA" : "Comece pelo prompt";

  return (
    <form onSubmit={enviar} className="nova-corpo conc-mesa">
      <div className="nova-coluna">
        <PromptIa prompt={prompt.prompt} onCopiado={() => setCopiado(true)} />

        {/* a folha do sistema em pé, com a do banco atrás: o arquivo da IA vira o extrato do sistema */}
        <label
          className="ia-folha"
          data-pronto={arquivo && !grandeDemais ? "" : undefined}
          data-arrastando={arrastando ? "" : undefined}
          onDragOver={(event) => {
            event.preventDefault();
            if (inativa) return;
            setArrastando(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setArrastando(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setArrastando(false);
            if (inativa) return;
            const soltos = Array.from(event.dataTransfer.files);
            if (soltos.length > 1) {
              setErros([]);
              setFalhouEnvio(false);
              return setErro("Solte um arquivo por vez.");
            }
            const solto = soltos[0];
            if (!solto) return;
            if (!/\.(json|txt)$/i.test(solto.name)) {
              setErros([]);
              setFalhouEnvio(false);
              return setErro("O arquivo da IA precisa ser JSON ou TXT.");
            }
            escolher(solto);
          }}
        >
          <span className="rotulo nova-folha-rotulo">
            <span className="nova-folha-icone">{arquivo && !grandeDemais ? <Check aria-hidden="true" /> : <FileJson aria-hidden="true" />}</span>
            Arquivo que a IA devolveu
          </span>
          <strong className="nova-folha-titulo">{arquivo ? arquivo.name : "Solte aqui o JSON da IA"}</strong>
          {arquivo ? (
            <span className="nova-folha-dica">
              <span>{tamanho(arquivo.size)}</span> · <span className="nova-folha-trocar">Trocar arquivo</span>
            </span>
          ) : (
            <span className="nova-folha-dica">JSON ou TXT, até 4 MB. Solte aqui ou clique para escolher.</span>
          )}
          {arquivo && (
            <span className="ia-json" aria-hidden="true">
              {[40, 86, 78, 90, 70, 82].map((largura, i) => (
                <i key={i} style={{ width: `${largura}%` }} />
              ))}
            </span>
          )}
          <input
            className="nova-folha-input"
            type="file"
            accept=".json,.txt"
            aria-label="Arquivo da IA"
            disabled={inativa}
            onChange={(e) => {
              // cancelar a janela de escolha não apaga o arquivo que já estava
              const lista = e.target.files ? Array.from(e.target.files) : [];
              e.target.value = "";
              if (lista.length > 1) {
                setErros([]);
                setFalhouEnvio(false);
                return setErro("Solte um arquivo por vez.");
              }
              const escolhido = lista[0];
              if (escolhido) escolher(escolhido);
            }}
          />
        </label>

        {comErros && erro && <ErrosImportacaoIa erro={erro} erros={erros} totalErros={totalErros} />}
      </div>

      <aside className="conc-previa" aria-label="Importação via IA">
        <span className="rotulo">Nova conciliação · relatório de lançamentos</span>
        <h2 className="conc-previa-titulo" aria-live="polite">
          {titulo}
        </h2>
        <Guia
          titulo="Como importar"
          subtitulo="A conferência final é sua"
          passos={PASSOS}
          feitos={[copiado, copiado && arquivo !== null, arquivo !== null && !comErros && !grandeDemais]}
        />
        <dl className="conc-previa-dados">
          <dt>Formato</dt>
          <dd>JSON ou TXT, até 4 MB</dd>
          <dt>Extrato do banco</dt>
          <dd>Continua em OFX ou CSV</dd>
          <dt>Depois</dt>
          <dd>Você confere as linhas num rascunho antes de confirmar</dd>
        </dl>
        <div className="conc-previa-acoes">
          <button
            type="submit"
            className="btn nova-conciliar"
            disabled={!arquivo || grandeDemais || enviando || inativa}
            aria-describedby={aviso ? "erro-importacao-ia" : undefined}
          >
            {enviando ? "Lendo o arquivo…" : "Importar e conferir"}
            {!enviando && <ArrowRight aria-hidden="true" />}
          </button>
          {falhouEnvio && arquivo && !grandeDemais && !comErros && (
            <button type="submit" className="btn btn-secondary" disabled={enviando || inativa}>
              Tentar de novo
            </button>
          )}
        </div>
        <AvisoDeContaInativa />
        {/* embaixo do botão, no painel preso ao topo: debaixo do cartão do arquivo, o aviso caía fora da janela */}
        {aviso && <MensagemErro id="erro-importacao-ia">{aviso}</MensagemErro>}
        <p className="nova-nota">
          <ShieldCheck aria-hidden="true" />
          <span>Nesta importação, o Ledgr não usa IA: ele só recebe o arquivo que você traz. Nada entra no sistema antes de você confirmar.</span>
        </p>
      </aside>
    </form>
  );
}
