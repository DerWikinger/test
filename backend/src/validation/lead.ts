export type LeadField = "name" | "email" | "message" | "requestId" | "body";

export interface FieldError {
  field: LeadField;
  code: string;
  message: string;
}

export interface LeadInput {
  name: string;
  email: string;
  message: string;
  requestId?: string;
}

export type ValidationResult =
  | { ok: true; value: LeadInput }
  | { ok: false; errors: FieldError[] };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_MAX = 100;
const EMAIL_MAX = 254;
const MESSAGE_MAX = 2000;
const REQUEST_ID_MAX = 64;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function pushError(
  errors: FieldError[],
  field: LeadField,
  code: string,
  message: string,
): void {
  errors.push({ field, code, message });
}

export function validateLeadInput(body: unknown): ValidationResult {
  if (!isPlainObject(body)) {
    return {
      ok: false,
      errors: [
        {
          field: "body",
          code: "invalid_body",
          message: "Некорректное тело запроса",
        },
      ],
    };
  }

  const errors: FieldError[] = [];

  const rawName = body.name;
  let name = "";
  if (rawName === undefined || rawName === null) {
    pushError(errors, "name", "required", "Укажите имя");
  } else if (typeof rawName !== "string") {
    pushError(errors, "name", "invalid_type", "Некорректный тип поля");
  } else {
    name = rawName.trim();
    if (name.length === 0) {
      pushError(errors, "name", "required", "Укажите имя");
    } else if (name.length > NAME_MAX) {
      pushError(errors, "name", "too_long", "Имя слишком длинное");
    }
  }

  const rawEmail = body.email;
  let email = "";
  if (rawEmail === undefined || rawEmail === null) {
    pushError(errors, "email", "required", "Укажите email");
  } else if (typeof rawEmail !== "string") {
    pushError(errors, "email", "invalid_type", "Некорректный тип поля");
  } else {
    email = rawEmail.trim().toLowerCase();
    if (email.length === 0) {
      pushError(errors, "email", "required", "Укажите email");
    } else if (email.length > EMAIL_MAX) {
      pushError(errors, "email", "too_long", "Email слишком длинный");
    } else if (!EMAIL_PATTERN.test(email)) {
      pushError(errors, "email", "invalid_format", "Некорректный email");
    }
  }

  const rawMessage = body.message;
  let message = "";
  if (rawMessage !== undefined && rawMessage !== null) {
    if (typeof rawMessage !== "string") {
      pushError(errors, "message", "invalid_type", "Некорректный тип поля");
    } else {
      message = rawMessage.trim();
      if (message.length > MESSAGE_MAX) {
        pushError(errors, "message", "too_long", "Сообщение слишком длинное");
      }
    }
  }

  const rawRequestId = body.requestId;
  let requestId: string | undefined;
  if (rawRequestId !== undefined && rawRequestId !== null) {
    if (typeof rawRequestId !== "string") {
      pushError(errors, "requestId", "invalid_type", "Некорректный тип поля");
    } else {
      const trimmed = rawRequestId.trim();
      if (trimmed.length > REQUEST_ID_MAX) {
        pushError(
          errors,
          "requestId",
          "too_long",
          "Некорректный идентификатор запроса",
        );
      } else if (trimmed.length > 0) {
        requestId = trimmed;
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const value: LeadInput = { name, email, message };
  if (requestId !== undefined) {
    value.requestId = requestId;
  }
  return { ok: true, value };
}

export function isHoneypotFilled(body: unknown): boolean {
  if (!isPlainObject(body)) {
    return false;
  }
  const value = body.hpField;
  if (value === undefined || value === null) {
    return false;
  }
  if (typeof value !== "string") {
    return true;
  }
  return value.trim().length > 0;
}
