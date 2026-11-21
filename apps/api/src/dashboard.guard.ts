import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, timingSafeEqual } from "node:crypto";

@Injectable()
export class DashboardGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.DASHBOARD_ACCESS_TOKEN?.trim();
    if (!expected) return true;
    if (expected.length < 16) {
      throw new UnauthorizedException("Dashboard access token is not configured securely");
    }
    const request = context.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
    const rawHeader = request.headers["x-dashboard-token"] ?? request.headers["x-admin-api-key"] ?? request.headers.authorization;
    const headerVal = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const supplied = headerVal?.startsWith("Bearer ") ? headerVal.slice(7).trim() : headerVal?.trim();
    if (!supplied) throw new UnauthorizedException("Dashboard authentication required");
    const left = createHash("sha256").update(supplied).digest();
    const right = createHash("sha256").update(expected).digest();
    if (!timingSafeEqual(left, right)) throw new UnauthorizedException("Invalid dashboard access token");
    return true;
  }
}
