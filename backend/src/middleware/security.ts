import type {
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from "express";

export function securityHeaders(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  if (
    request.path === "/api" ||
    request.path.startsWith("/api/")
  ) {
    response.setHeader("Cache-Control", "no-store");
  }
  next();
}

export function requireJson(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (!request.is("application/json")) {
    response.status(415).json({
      ok: false,
      error: "unsupported_media_type",
    });
    return;
  }
  next();
}

export function postOnly(handler: RequestHandler): RequestHandler {
  return (request, response, next) => {
    if (request.method === "POST") {
      handler(request, response, next);
      return;
    }
    next();
  };
}
