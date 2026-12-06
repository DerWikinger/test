import type { NextFunction, Request, Response } from "express";

interface BodyParserError {
  type?: string;
}

export function apiErrorHandler(
  error: unknown,
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (response.headersSent) {
    next(error);
    return;
  }

  const type =
    typeof error === "object" && error !== null && "type" in error
      ? (error as BodyParserError).type
      : undefined;

  if (type === "entity.too.large") {
    response.status(413).json({
      ok: false,
      error: "payload_too_large",
    });
    return;
  }

  if (type === "entity.parse.failed") {
    response.status(400).json({
      ok: false,
      error: "invalid_json",
    });
    return;
  }

  response.status(500).json({ ok: false, error: "internal_error" });
}
