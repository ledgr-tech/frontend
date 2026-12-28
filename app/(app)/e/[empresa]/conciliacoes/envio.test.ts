import { afterEach, expect, it, vi } from "vitest";
import { aguardarProcessamento, ehPdf, enviarSeNecessario, marcarEtapa, mesmoArquivo, motivoDaRecusa, periodosSemDiaEmComum, segurarEtapa } from "./envio";
import { enviarExtrato, situacaoDoExtrato, type SituacaoExtrato } from "./acoes";

vi.mock("./acoes", () => ({ situacaoDoExtrato: vi.fn(), enviarExtrato: vi.fn() }));
const consultar = vi.mocked(situacaoDoExtrato);
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

it.each([
  ["meses diferentes", "2026-09-01", "2026-09-30", "2026-10-01", "2026-10-31", { banco: "01/09/2026 a 30/09/2026", sistema: "01/10/2026 a 31/10/2026" }],
  ["o sistema antes do banco, num dia só", "2026-10-01", "2026-10-31", "2026-09-04", "2026-09-04", { banco: "01/10/2026 a 31/10/2026", sistema: "04/09/2026" }],
  ["virada de mês com um dia em comum", "2026-09-01", "2026-10-01", "2026-10-01", "2026-10-31", null],
  ["um dentro do outro", "2026-09-01", "2026-09-30", "2026-09-10", "2026-09-12", null],
  ["sem período de um lado", "2026-09-01", "2026-09-30", null, null, null],
  ["backend que não manda o período", undefined, undefined, undefined, undefined, null],
])("períodos sem dia em comum: %s", (_caso, bancoInicio, bancoFim, sistemaInicio, sistemaFim, esperado) => {
  const lido = (periodo_inicio?: string | null, periodo_fim?: string | null) => ({ periodo_inicio, periodo_fim }) as SituacaoExtrato;
  expect(periodosSemDiaEmComum(lido(bancoInicio, bancoFim), lido(sistemaInicio, sistemaFim))).toEqual(esperado);
});

it("tolera duas falhas transitórias da consulta e mantém o id", async () => {
  vi.useFakeTimers();
  consultar.mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ok: false, status: 503, erro: "indisponível" })
    .mockResolvedValueOnce({ ok: true, dados: {
      origem: "banco", extrato_id: "a", status: "concluido", erros: [], quantidade_lancamentos: 3,
    } });
  const resultado = aguardarProcessamento("a", () => true);
  await vi.runAllTimersAsync();
  expect(await resultado).toMatchObject({ status: "concluido" });
  expect(consultar).toHaveBeenCalledTimes(3);
  expect(enviarExtrato).not.toHaveBeenCalled();
});

it.each([401, 403, 404, 429, 503])("limita as consultas após %i", async (status) => {
  vi.useFakeTimers();
  consultar.mockResolvedValue({ ok: false, status, erro: "falha" });
  const resultado = aguardarProcessamento("a", () => true);
  await vi.runAllTimersAsync();
  expect(await resultado).toMatchObject({ status });
  expect(consultar).toHaveBeenCalledTimes(status === 503 ? 3 : 1);
});

it("não envia o arquivo de novo se a consulta do id salvo falhou sem confirmar a ausência", async () => {
  const arquivo = new File(["x"], "banco.ofx");
  consultar.mockResolvedValue({ ok: false, status: 403, erro: "acesso revogado" });
  expect(await enviarSeNecessario(arquivo, "banco", { banco: { arquivo, id: "a" } }, () => true)).toMatchObject({ status: 403 });
  expect(enviarExtrato).not.toHaveBeenCalled();
});

it("envia o arquivo de novo quando a leitura anterior terminou em erro", async () => {
  const arquivo = new File(["x"], "banco.ofx");
  const enviados = { banco: { arquivo, id: "a" } };
  consultar.mockResolvedValue({ ok: true, dados: {
    origem: "banco", extrato_id: "a", status: "erro", erros: [], quantidade_lancamentos: 0,
  } });
  vi.mocked(enviarExtrato).mockResolvedValue({ ok: true, dados: { extratoId: "b" } } as Awaited<ReturnType<typeof enviarExtrato>>);
  expect(await enviarSeNecessario(arquivo, "banco", enviados, () => true)).toMatchObject({ ok: true, dados: { extratoId: "b" } });
  expect(enviados.banco.id).toBe("b");
});

it("não volta a consultar se a tela saiu durante a espera", async () => {
  vi.useFakeTimers();
  let viva = true;
  consultar.mockResolvedValue({ ok: false, status: 503, erro: "falha" });
  const resultado = aguardarProcessamento("a", () => viva);
  await vi.advanceTimersByTimeAsync(10);
  viva = false;
  await vi.runAllTimersAsync();
  expect(await resultado).toBeNull();
  expect(consultar).toHaveBeenCalledTimes(1);
});

it("esgota a espera sem repetir o envio e recupera o mesmo id depois", async () => {
  vi.useFakeTimers();
  const arquivo = new File(["x"], "banco.ofx");
  const enviados = { banco: { arquivo, id: "a" } };
  const dados = { origem: "banco" as const, extrato_id: "a", erros: [], quantidade_lancamentos: 3 };
  consultar.mockResolvedValue({ ok: true, dados: { ...dados, status: "processando" } });
  const primeira = enviarSeNecessario(arquivo, "banco", enviados, () => true);
  await vi.runAllTimersAsync();
  expect(await primeira).toMatchObject({ ok: false, status: 504 });
  consultar.mockResolvedValueOnce({ ok: true, dados: { ...dados, status: "concluido" } });
  expect(await enviarSeNecessario(arquivo, "banco", enviados, () => true)).toMatchObject({
    ok: true, dados: { extratoId: "a" },
  });
  expect(enviarExtrato).not.toHaveBeenCalled();
});

it("as quatro etapas rápidas somam 1,4 s de palco", async () => {
  vi.useFakeTimers();
  const inicio = { current: 0 };
  const antes = Date.now();
  for (let i = 0; i < 4; i++) {
    marcarEtapa(inicio);
    const fim = segurarEtapa(inicio);
    await vi.runAllTimersAsync();
    await fim;
  }
  expect(Date.now() - antes).toBe(1400);
});

// O extrato recusado pode ter milhares de linhas boas (o teto de erros do backend): a frase não diz quantas passaram (#693).
it.each([
  ["banco", "3", "o arquivo tem mais de 1.000 linhas com erro e não foi importado. Primeiro erro: Valor inválido no CSV: 'x'"],
  ["sistema", "2", "Valor inválido no CSV: 'doze'"],
] as const)("a recusa do extrato do %s traz a linha e o motivo do backend, como vieram", (origem, identificador, motivo) => {
  const recusado = { origem, status: "erro", erros: [{ identificador, motivo }] } as unknown as SituacaoExtrato;
  expect(motivoDaRecusa(recusado)).toBe(`O extrato do ${origem} não foi importado (linha ${identificador}: ${motivo}).`);
});

it("sem motivo do backend, a recusa pede para conferir o arquivo", () => {
  const recusado = { origem: "banco", status: "erro", erros: [] } as unknown as SituacaoExtrato;
  expect(motivoDaRecusa(recusado)).toBe(
    "O servidor não conseguiu ler o extrato do banco. Confira se é o arquivo certo, exportado em OFX ou CSV.",
  );
});

it("reconhece o PDF pelo nome ou pelo tipo", () => {
  expect(ehPdf(new File(["%PDF"], "relatorio.pdf"))).toBe(true);
  expect(ehPdf(new File(["%PDF"], "relatorio.PDF", { type: "application/pdf" }))).toBe(true);
  expect(ehPdf(new File(["a"], "extrato.csv", { type: "text/csv" }))).toBe(false);
});

it("trata como o mesmo arquivo o que tem nome, tamanho e data iguais", () => {
  const a = new File(["abc"], "extrato.csv", { lastModified: 10 });
  const b = new File(["abc"], "extrato.csv", { lastModified: 10 });
  const outro = new File(["abc"], "extrato.csv", { lastModified: 11 });
  expect(mesmoArquivo(a, b)).toBe(true);
  expect(mesmoArquivo(a, a)).toBe(true);
  expect(mesmoArquivo(a, outro)).toBe(false);
});
