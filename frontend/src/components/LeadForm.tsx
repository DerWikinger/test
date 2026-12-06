import type { ReactElement } from "react";
import { content } from "../content.ts";

export default function LeadForm(): ReactElement {
  return (
    <form
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      onSubmit={(event) => event.preventDefault()}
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
            id="lead-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder={content.form.namePlaceholder}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
        </div>

        <div>
          <label
            htmlFor="lead-email"
            className="block text-sm font-medium text-slate-700"
          >
            {content.form.emailLabel}
          </label>
          <input
            id="lead-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder={content.form.emailPlaceholder}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
        </div>

        <div>
          <label
            htmlFor="lead-message"
            className="block text-sm font-medium text-slate-700"
          >
            {content.form.messageLabel}
          </label>
          <textarea
            id="lead-message"
            name="message"
            rows={4}
            placeholder={content.form.messagePlaceholder}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
        </div>

        <div
          className="absolute -left-[9999px] h-px w-px overflow-hidden"
          aria-hidden="true"
        >
          <label htmlFor="lead-hp">Не заполняйте это поле</label>
          <input
            id="lead-hp"
            name="hpField"
            type="text"
            tabIndex={-1}
            autoComplete="off"
          />
        </div>

        <button
          type="submit"
          className="w-full rounded-lg bg-orange-600 px-4 py-3 font-semibold text-white transition hover:bg-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
        >
          {content.form.submit}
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
