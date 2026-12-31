// @vitest-environment node
//
// jose confere o tipo da chave contra o Uint8Array global; no jsdom o global é
// outro e a mesma chave é recusada. Este módulo só roda no servidor de qualquer
// forma, então o ambiente certo pra testar é o node.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { decodeJwt, decodeProtectedHeader, SignJWT } from "jose";
import { DURACAO_SESSAO_SEGUNDOS, assinarToken, lerToken } from "./token";
// O vetor do contrato, copiado de `02-decisoes/anexos/05-contrato-jwt-vetor.json` do vault.
// O backend tem o mesmo arquivo e prova que aceita este token (issue #71 dele).
import vetor from "./contrato_jwt.json";

const SEGREDO = "segredo-de-teste-compartilhado-com-o-backend";

const CLAIMS = {
  usuarioId: "9f4b1a2c-3d5e-4f60-8a71-2b3c4d5e6f70",
  email: "financeiro@telhacerta.com.br",
  contaId: "1a2b3c4d-5e6f-4071-8293-a4b5c6d7e8f9",
};

describe("token do backend", () => {
  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = SEGREDO;
  });

  afterEach(() => {
    delete process.env.NEXTAUTH_SECRET;
    vi.useRealTimers();
  });

  it("assina exatamente o token do vetor do contrato com o backend", async () => {
    // Se isto quebrar, o formato mudou (claims, algoritmo ou validade) e o backend precisa
    // saber: gere o vetor de novo com o assinarToken (mesmo relógio, segredo e claims) e
    // atualize o vault e o `tests/fixtures/contrato_jwt.json` do backend.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(vetor.instante_utc));
    process.env.NEXTAUTH_SECRET = vetor.segredo;

    expect(await assinarToken(vetor.claims_entrada)).toBe(vetor.token);
  });

  it("assina em HS256, que é o que o PyJWT do backend espera", async () => {
    const token = await assinarToken(CLAIMS);
    expect(decodeProtectedHeader(token).alg).toBe("HS256");
  });

  it("leva os claims do contrato, com conta_id em snake_case", async () => {
    const payload = decodeJwt(await assinarToken(CLAIMS));
    // é o único claim que o backend lê para resolver o tenant — sem ele, 401
    expect(payload.conta_id).toBe(CLAIMS.contaId);
    expect(payload.sub).toBe(CLAIMS.usuarioId);
    expect(payload.email).toBe(CLAIMS.email);
    expect(payload.iat).toBeTypeOf("number");
    expect(payload.exp).toBeTypeOf("number");
  });

  it("ainda lê o empresa_id legado como id da conta, para sessões emitidas antes da troca", async () => {
    const token = await new SignJWT({ empresa_id: CLAIMS.contaId, auth_time: Math.floor(Date.now() / 1000) })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(CLAIMS.usuarioId)
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(SEGREDO));
    expect((await lerToken(token))?.contaId).toBe(CLAIMS.contaId);
  });

  it("vale 7 dias, e não os 30 que o NextAuth usaria por padrão", async () => {
    const payload = decodeJwt(await assinarToken(CLAIMS));
    expect(payload.exp! - payload.iat!).toBe(DURACAO_SESSAO_SEGUNDOS);
  });

  it("volta a ler o que assinou", async () => {
    const claims = { ...CLAIMS, authTime: Math.floor(Date.now() / 1000) };
    expect(await lerToken(await assinarToken(claims))).toEqual(claims);
  });

  it("leva o auth_time do login quando ele existe (#75)", async () => {
    const payload = decodeJwt(await assinarToken({ ...CLAIMS, authTime: 1791374400 }));
    expect(payload.auth_time).toBe(1791374400);
  });

  it("sem auth_time, não inventa um: o backend recusa e a pessoa entra de novo", async () => {
    const token = await assinarToken(CLAIMS);
    expect(decodeJwt(token)).not.toHaveProperty("auth_time");
    expect(await lerToken(token)).toBeNull();
  });

  it("volta a ler o auth_time que assinou", async () => {
    // um login recente: o de mais de 7 dias é recusado (teste abaixo)
    const comLogin = { ...CLAIMS, authTime: Math.floor(Date.now() / 1000) - 3600 };
    expect(await lerToken(await assinarToken(comLogin))).toEqual(comLogin);
  });

  it("renovar a sessão troca iat e exp, mas mantém o auth_time do login", async () => {
    // a renovação do NextAuth é exatamente isto: decode do cookie atual, encode de novo
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-07T12:00:00Z"));
    const primeiro = await assinarToken({ ...CLAIMS, authTime: 1791374400 });

    vi.setSystemTime(new Date("2026-10-09T08:30:00Z"));
    const renovado = await assinarToken((await lerToken(primeiro))!);

    const antes = decodeJwt(primeiro);
    const depois = decodeJwt(renovado);
    expect(depois.iat).toBeGreaterThan(antes.iat!);
    expect(depois.auth_time).toBe(1791374400);
  });

  it("recusa token assinado com outro segredo", async () => {
    const token = await assinarToken(CLAIMS);
    process.env.NEXTAUTH_SECRET = "outro-segredo-qualquer-com-tamanho-ok";
    // é exatamente o que acontece se o valor divergir entre a Vercel e o Railway
    expect(await lerToken(token)).toBeNull();
  });

  it("recusa token vencido em vez de estourar", async () => {
    const vencido = await new SignJWT({ conta_id: CLAIMS.contaId, auth_time: Math.floor(Date.now() / 1000) })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(CLAIMS.usuarioId)
      .setExpirationTime("-1s")
      .sign(new TextEncoder().encode(SEGREDO));
    expect(await lerToken(vencido)).toBeNull();
  });

  it.each([
    ["sem sub", (jwt: SignJWT) => jwt.setExpirationTime("1h")],
    ["sem exp", (jwt: SignJWT) => jwt.setSubject(CLAIMS.usuarioId)],
  ])("recusa token %s, que o backend também recusaria", async (_, montar) => {
    const token = await montar(new SignJWT({ conta_id: CLAIMS.contaId, auth_time: Math.floor(Date.now() / 1000) }).setProtectedHeader({ alg: "HS256" })).sign(
      new TextEncoder().encode(SEGREDO),
    );
    expect(await lerToken(token)).toBeNull();
  });

  it("recusa a sessão com login de mais de 7 dias, mesmo renovada", async () => {
    // o exp anda a cada renovação; o limite absoluto conta do auth_time (backend #75)
    const agora = Math.floor(Date.now() / 1000);
    const antigo = await assinarToken({ ...CLAIMS, authTime: agora - DURACAO_SESSAO_SEGUNDOS - 60 });
    const recente = await assinarToken({ ...CLAIMS, authTime: agora - 60 });

    expect(await lerToken(antigo)).toBeNull();
    expect(await lerToken(recente)).toMatchObject({ email: CLAIMS.email, authTime: agora - 60 });
  });

  it.each([
    ["texto", "1791374400"],
    ["fração", 1791374400.5],
    ["nulo", null],
    ["lista", [1791374400]],
  ])("recusa auth_time que não é inteiro (%s): sem ele não há como contar os 7 dias", async (_, authTime) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(1791374400_000));
    const token = await new SignJWT({ conta_id: CLAIMS.contaId, auth_time: authTime })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(CLAIMS.usuarioId)
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(SEGREDO));
    expect(await lerToken(token)).toBeNull();
  });

  it("não assina com segredo ausente", async () => {
    delete process.env.NEXTAUTH_SECRET;
    // silêncio aqui significaria assinar com chave vazia, que qualquer um forja
    await expect(assinarToken(CLAIMS)).rejects.toThrow("NEXTAUTH_SECRET");
  });
});
