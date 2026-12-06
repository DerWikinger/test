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
        className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 outline-none sm:p-8"
        role="status"
        aria-live="polite"
      >
        <h2 className="text-2xl font-semibold text-emerald-900">
          {content.form.successTitle}
        </h2>
        <p className="mt-2 text-emerald-800">{content.form.successText}</p>
      </div>
    );
  }

  return (
    <form
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      noValidate
    >
      <h2 className="text-2xl font-semibold">{content.form.title}</h2>
      <p className="mt-2 text-slate-600">{content.form.text}</p>

      <div className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="lead-name"
            className="block text-sm font-medium text-slate-700"
          >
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
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
          {errors.name !== undefined && (
            <p
              id="lead-name-error"
              role="alert"
              className="mt-1 text-sm text-red-600"
            >
              {content.form.errors[errors.name]}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="lead-email"
            className="block text-sm font-medium text-slate-700"
          >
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
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
          {errors.email !== undefined && (
            <p
              id="lead-email-error"
              role="alert"
              className="mt-1 text-sm text-red-600"
            >
              {content.form.errors[errors.email]}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="lead-message"
            className="block text-sm font-medium text-slate-700"
          >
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
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
          {errors.message !== undefined && (
            <p
              id="lead-message-error"
              role="alert"
              className="mt-1 text-sm text-red-600"
            >
              {content.form.errors[errors.message]}
            </p>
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
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {serverError}
          </p>
        )}

        <button
          type="submit"
          disabled={status === "submitting"}
          className="w-full rounded-lg bg-orange-600 px-4 py-3 font-semibold text-white transition hover:bg-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 disabled:cursor-not-allowed disabled:bg-orange-300"
        >
          {status === "submitting"
            ? content.form.submitting
            : status === "error"
              ? content.form.retry
              : content.form.submit}
        </button>

        <p className="text-xs leading-relaxed text-slate-500">
          {content.form.consent}{" "}
          <a
            href="#privacy"
            className="underline decoration-orange-400 underline-offset-2 hover:text-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            {content.form.privacyLink}
          </a>
        </p>
      </div>
    </form>
  );
}
