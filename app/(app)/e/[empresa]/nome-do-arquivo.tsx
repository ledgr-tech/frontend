/** Extensão no fim do nome (".ofx", ".csv", ".json"); ponto no meio com espaço ou sem extensão fica no nome-base. */
const EXTENSAO = /\.[A-Za-z0-9]{1,5}$/;

/**
 * O nome de um arquivo numa linha só, cortado no fim do nome-base com a extensão sempre à vista
 * ("ledgr-lancamen….json"). O nome inteiro vai no `title` e, inteiro e numa peça só, para o leitor
 * de tela: as duas partes à vista são itens de um flex, que ele leria como dois blocos.
 */
export function NomeDoArquivo({ nome, prefixo = "" }: { nome: string; prefixo?: string }) {
  const casamento = EXTENSAO.exec(nome);
  const extensao = casamento ? casamento[0] : "";
  const nomeBase = casamento ? nome.slice(0, casamento.index) : nome;
  return (
    <span className="hist-arquivo-nome" title={nome}>
      <span className="hist-arquivo-inicio" aria-hidden="true">
        {prefixo + nomeBase}
      </span>
      {extensao && (
        <span className="hist-arquivo-fim" aria-hidden="true">
          {extensao}
        </span>
      )}
      <span className="sr-only">{prefixo + nome}</span>
    </span>
  );
}
