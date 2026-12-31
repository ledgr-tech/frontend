import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Visitas } from "./visitas";

type AntesDeEnviar = (evento: { type: "pageview"; url: string }) => { type: string; url: string } | null;
const analytics = vi.hoisted(() => vi.fn());
vi.mock("@vercel/analytics/next", () => ({
  Analytics: (props: unknown) => {
    analytics(props);
    return null;
  },
}));

it("o endereço passa pela limpeza antes de ir ao Analytics, e o que não é endereço não vai", () => {
  render(<Visitas />);
  const { beforeSend } = analytics.mock.calls[0][0] as { beforeSend: AntesDeEnviar };

  expect(
    beforeSend({
      type: "pageview",
      url: "https://ledgr.app/e/3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20/extratos?busca=x#token=y",
    }),
  ).toEqual({ type: "pageview", url: "https://ledgr.app/e/[id]/extratos" });
  expect(beforeSend({ type: "pageview", url: "não é endereço" })).toBeNull();
});
