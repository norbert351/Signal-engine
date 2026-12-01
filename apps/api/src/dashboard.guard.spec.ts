import { ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { afterEach, describe, expect, it } from "vitest";
import { DashboardGuard } from "./dashboard.guard.js";

function makeContext(headers: Record<string, string | string[] | undefined>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers })
    })
  } as unknown as ExecutionContext;
}

describe("DashboardGuard (Fail-Closed Authentication)", () => {
  const guard = new DashboardGuard();
  const originalToken = process.env.DASHBOARD_ACCESS_TOKEN;

  afterEach(() => {
    if (originalToken === undefined) delete process.env.DASHBOARD_ACCESS_TOKEN;
    else process.env.DASHBOARD_ACCESS_TOKEN = originalToken;
  });

  it("denies access when DASHBOARD_ACCESS_TOKEN is unset (fail closed)", () => {
    delete process.env.DASHBOARD_ACCESS_TOKEN;
    expect(() => guard.canActivate(makeContext({ "x-dashboard-token": "some-token-value-12345" }))).toThrow(
      UnauthorizedException
    );
  });

  it("denies access when DASHBOARD_ACCESS_TOKEN is empty or too short", () => {
    process.env.DASHBOARD_ACCESS_TOKEN = "   ";
    expect(() => guard.canActivate(makeContext({ "x-dashboard-token": "   " }))).toThrow(UnauthorizedException);

    process.env.DASHBOARD_ACCESS_TOKEN = "short-token";
    expect(() => guard.canActivate(makeContext({ "x-dashboard-token": "short-token" }))).toThrow(
      UnauthorizedException
    );
  });

  it("denies access when supplied token is missing, empty, or invalid", () => {
    process.env.DASHBOARD_ACCESS_TOKEN = "valid-staging-token-minimum-16-chars";
    expect(() => guard.canActivate(makeContext({}))).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(makeContext({ "x-dashboard-token": "   " }))).toThrow(UnauthorizedException);
    expect(() =>
      guard.canActivate(makeContext({ "x-dashboard-token": "wrong-staging-token-minimum-16-chars" }))
    ).toThrow(UnauthorizedException);
  });

  it("allows access when valid token is supplied via x-dashboard-token or Bearer authorization", () => {
    const token = "valid-staging-token-minimum-16-chars";
    process.env.DASHBOARD_ACCESS_TOKEN = token;
    expect(guard.canActivate(makeContext({ "x-dashboard-token": token }))).toBe(true);
    expect(guard.canActivate(makeContext({ authorization: `Bearer ${token}` }))).toBe(true);
  });
});
