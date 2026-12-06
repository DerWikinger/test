import type { ReactElement } from "react";
import { content } from "../content.ts";
import LeadForm from "./LeadForm.tsx";

export default function LandingPage(): ReactElement {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <a
            href="#"
            className="text-lg font-semibold tracking-tight text-orange-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            {content.brand}
          </a>
          <a
            href="#lead-form"
            className="shrink-0 rounded-full bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            {content.hero.primaryCta}
          </a>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
          <p className="text-sm font-semibold uppercase tracking-wide text-orange-600">
            {content.hero.eyebrow}
          </p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            {content.hero.title}
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-600">
            {content.hero.text}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#lead-form"
              className="rounded-lg bg-orange-600 px-6 py-3 text-center font-semibold text-white transition hover:bg-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              {content.hero.primaryCta}
            </a>
            <a
              href="#benefits"
              className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-center font-semibold text-slate-700 transition hover:border-slate-400 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              {content.hero.secondaryCta}
            </a>
          </div>
        </section>

        <section
          id="benefits"
          className="scroll-mt-24 border-y border-slate-200 bg-white py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-2xl font-semibold sm:text-3xl">
              {content.benefitsTitle}
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {content.benefits.map((benefit) => (
                <article
                  key={benefit.title}
                  className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-6"
                >
                  <h3 className="text-lg font-semibold">{benefit.title}</h3>
                  <p className="mt-2 text-slate-600">{benefit.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
            <div className="min-w-0">
              <h2 className="text-2xl font-semibold sm:text-3xl">
                {content.offer.title}
              </h2>
              <p className="mt-4 text-lg text-slate-600">
                {content.offer.text}
              </p>
              <ul className="mt-6 space-y-3">
                {content.offer.points.map((point) => (
                  <li key={point} className="flex gap-3 text-slate-700">
                    <span
                      aria-hidden="true"
                      className="mt-1 h-2 w-2 shrink-0 rounded-full bg-orange-500"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div id="lead-form" className="min-w-0 scroll-mt-24">
              <LeadForm />
            </div>
          </div>
        </section>

        <section
          id="privacy"
          className="scroll-mt-24 border-t border-slate-200 bg-white py-12"
        >
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="text-xl font-semibold">{content.privacy.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {content.privacy.text}
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-900 py-8 text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>{content.footer.note}</p>
          <p>{content.footer.contact}</p>
        </div>
      </footer>
    </div>
  );
}
