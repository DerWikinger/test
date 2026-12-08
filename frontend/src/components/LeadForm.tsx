import { useEffect, useRef, useState } from "react";
import type {
  ChangeEvent,
  FormEvent,
  ReactElement,
} from "react";
import { content } from "../content.ts";
import { submitLead } from "../lib/api.ts";
import type { ApiErrorPayload } from "../lib/api.ts";
import {
  normalizeLeadForm,
  validateLeadForm,
} from "../lib/validation.ts";
import type {
  LeadFormErrors,
  LeadFormValues,
} from "../lib/validation.ts";

type FormStatus = "idle" | "submitting" | "success" | "error";

function createRequestId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function mapServerErrors(payload: ApiErrorPayload): LeadFormErrors {
  const errors: LeadFormErrors = {};
  for (const error of payload.errors ?? []) {
    if (error.field === "name") {
      errors.name =
        error.code === "too_long" ? "nameTooLong" : "nameRequired";
    } else if (error.field === "email") {
      errors.email =
        error.code === "too_long"
          ? "emailTooLong"
          : error.code === "invalid_format"
            ? "emailInvalid"
            : "emailRequired";
    } else if (error.field === "message") {
      errors.message = "messageTooLong";
    }
  }
  return errors;
}

function FieldError({
  id,
  message,
}: {
  id: string;
  message: string;
}): ReactElement {
  return (
    <p id={id} role="alert" className="stage-error-text">
      <span aria-hidden="true" className="stage-error-mark">
        ⚠
      </span>
      <span>{message}</span>
    </p>
  );
}

export default function LeadForm(): ReactElement {
  const [values, setValues] = useState<LeadFormValues>({
    name: "",
    email: "",
    message: "",
  });
  const [errors, setErrors] = useState<LeadFormErrors>({});
  const [status, setStatus] = useState<FormStatus>("idle");
  const [serverError, setServerError] = useState<string | null>(null);
  const [hpField, setHpField] = useState("");
  const [requestId] = useState(() => createRequestId());

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const successRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status === "success") {
      successRef.current?.focus();
    }
  }, [status]);

  function focusFirstError(nextErrors: LeadFormErrors): void {
    if (nextErrors.name !== undefined) {
      nameRef.current?.focus();
    } else if (nextErrors.email !== undefined) {
      emailRef.current?.focus();
    } else if (nextErrors.message !== undefined) {
      messageRef.current?.focus();
    }
  }

  function handleChange(field: keyof LeadFormValues) {
    return (
      event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ): void => {
      const value = event.target.value;
      setValues((current) => ({ ...current, [field]: value }));
      setErrors((current) => {
        if (current[field] === undefined) {
          return current;
        }
        const next = { ...current };
        delete next[field];
        return next;
      });
      if (status === "error") {
        setStatus("idle");
        setServerError(null);
      }
    };
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (status === "submitting") {
      return;
    }

    const nextErrors = validateLeadForm(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError(nextErrors);
      return;
    }

    setStatus("submitting");
    setServerError(null);

    const result = await submitLead({
      ...normalizeLeadForm(values),
      requestId,
      hpField,
    });

    if (result.ok) {
      setStatus("success");
      return;
    }

    if (result.status === 400 && result.payload !== null) {
      const nextServerErrors = mapServerErrors(result.payload);
      if (Object.keys(nextServerErrors).length > 0) {
        setErrors(nextServerErrors);
        setStatus("idle");
        focusFirstError(nextServerErrors);
        return;
      }
    }

    setStatus("error");
    setServerError(content.form.errorText);
  }

  if (status === "success") {
    return (
      <div
        ref={successRef}
        tabIndex={-1}
        className="stage-success-panel p-6 outline-none sm:p-8"
        role="status"
        aria-live="polite"
        data-status="success"
      >
        <h2 className="text-2xl font-semibold">
          {content.form.successTitle}
        </h2>
        <p className="mt-2">{content.form.successText}</p>
      </div>
    );
  }

  return (
    <form
      className="stage-panel rounded-2xl p-6 sm:p-8"
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      noValidate
      aria-busy={status === "submitting"}
      data-status={status}
    >
      <h2 className="text-2xl font-semibold">{content.form.title}</h2>
      <p className="stage-secondary mt-2">{content.form.text}</p>

      <div className="mt-6 space-y-4">
        <div>
          <label htmlFor="lead-name" className="stage-label">
            {content.form.nameLabel}
          </label>
          <input
            ref={nameRef}
            id="lead-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder={content.form.namePlaceholder}
            value={values.name}
            onChange={handleChange("name")}
            aria-invalid={errors.name !== undefined}
            aria-describedby={errors.name ? "lead-name-error" : undefined}
            required
            className="stage-input mt-1"
          />
          {errors.name !== undefined && (
            <FieldError
              id="lead-name-error"
              message={content.form.errors[errors.name]}
            />
          )}
        </div>

        <div>
          <label htmlFor="lead-email" className="stage-label">
            {content.form.emailLabel}
          </label>
          <input
            ref={emailRef}
            id="lead-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder={content.form.emailPlaceholder}
            value={values.email}
            onChange={handleChange("email")}
            aria-invalid={errors.email !== undefined}
            aria-describedby={
              errors.email ? "lead-email-error" : undefined
            }
            required
            className="stage-input mt-1"
          />
          {errors.email !== undefined && (
            <FieldError
              id="lead-email-error"
              message={content.form.errors[errors.email]}
            />
          )}
        </div>

        <div>
          <label htmlFor="lead-message" className="stage-label">
            {content.form.messageLabel}
          </label>
          <textarea
            ref={messageRef}
            id="lead-message"
            name="message"
            rows={4}
            placeholder={content.form.messagePlaceholder}
            value={values.message}
            onChange={handleChange("message")}
            aria-invalid={errors.message !== undefined}
            aria-describedby={
              errors.message ? "lead-message-error" : undefined
            }
            className="stage-input mt-1"
          />
          {errors.message !== undefined && (
            <FieldError
              id="lead-message-error"
              message={content.form.errors[errors.message]}
            />
          )}
        </div>

        <div
          className="absolute -left-[9999px] h-px w-px overflow-hidden"
          aria-hidden="true"
        >
          <label htmlFor="lead-hp">{content.form.honeypotLabel}</label>
          <input
            id="lead-hp"
            name="hpField"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={hpField}
            onChange={(event) => setHpField(event.target.value)}
          />
        </div>

        {status === "error" && serverError !== null && (
          <p role="alert" className="stage-error-panel px-3 py-2 text-sm">
            <span aria-hidden="true" className="stage-error-mark">
              ⚠{" "}
            </span>
            {serverError}
          </p>
        )}

        <button
          type="submit"
          disabled={status === "submitting"}
          className="stage-btn-accent w-full px-4 py-3"
        >
          {status === "submitting"
            ? content.form.submitting
            : status === "error"
              ? content.form.retry
              : content.form.submit}
        </button>

        <p className="stage-muted text-sm leading-relaxed">
          {content.form.consent}{" "}
          <a href="#privacy" className="stage-link">
            {content.form.privacyLink}
          </a>
        </p>
      </div>
    </form>
  );
}
