import { timingSafeEqual } from "node:crypto";

export function isAdminRequest(request: Request): boolean {
  const configuredToken = process.env.ADMIN_API_TOKEN;
  if (!configuredToken) return false;

  const authorization = request.headers.get("authorization") ?? "";
  const suppliedToken = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";

  const expected = Buffer.from(configuredToken);
  const supplied = Buffer.from(suppliedToken);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export function adminUnauthorized() {
  return Response.json({ error: "Authentication required." }, { status: 401 });
}
