import type { ReactElement } from "react";
import { content } from "../content.ts";
import LeadForm from "./LeadForm.tsx";

export default function LandingPage(): ReactElement {
  return (
    <div className="min-h-screen">
      <header className="stage-header sticky top-0 z-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <a href="#" className="stage-brand text-lg font-semibold tracking-tight">
            {content.brand}
          </a>
          <a
            href="#lead-form"
            className="stage-btn-accent shrink-0 px-4 py-2 text-sm"
          >
            {content.hero.primaryCta}
          </a>
        </div>
      </header>

      <main>
        <section className="stage-hero">
          <div className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
            <p className="stage-eyebrow text-sm font-semibold uppercase tracking-wide">
              {content.hero.eyebrow}
            </p>
            <h1 className="mt-4 max-w-3xl whitespace-pre-line text-4xl font-semibold tracking-[0.02em] sm:text-5xl lg:text-6xl">
              {content.hero.title}
            </h1>
            <p className="stage-secondary mt-5 max-w-2xl text-lg">
              {content.hero.text}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="#lead-form"
                className="stage-btn-accent px-6 py-3 text-center"
              >
                {content.hero.primaryCta}
              </a>
              <a
                href="#benefits"
                className="stage-btn-outline px-6 py-3 text-center"
              >
                {content.hero.secondaryCta}
              </a>
            </div>
          </div>
        </section>

        <section
          id="benefits"
          className="stage-section scroll-mt-24 border-y py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-2xl font-semibold sm:text-3xl">
              {content.benefitsTitle}
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {content.benefits.map((benefit) => (
                <article
                  key={benefit.title}
                  className="stage-panel min-w-0 rounded-2xl p-6"
                >
                  <h3 className="text-lg font-semibold">{benefit.title}</h3>
                  <p className="stage-secondary mt-2">{benefit.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
            <div className="stage-panel min-w-0 rounded-2xl p-6 sm:p-8">
              <h2 className="text-2xl font-semibold sm:text-3xl">
                {content.offer.title}
              </h2>
              <p className="stage-secondary mt-4 text-lg">
                {content.offer.text}
              </p>
              <ul className="mt-6 space-y-3">
                {content.offer.points.map((point) => (
                  <li key={point} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="stage-bullet mt-2 h-2 w-2 shrink-0 rounded-full"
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
          className="stage-section scroll-mt-24 border-t py-12"
        >
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 className="text-xl font-semibold">{content.privacy.title}</h2>
            <p className="stage-secondary mt-3 text-sm leading-relaxed">
              {content.privacy.text}
            </p>
          </div>
        </section>
      </main>

      <footer className="stage-footer border-t py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="stage-secondary">{content.footer.note}</p>
          <p className="stage-secondary">{content.footer.contact}</p>
        </div>
      </footer>
    </div>
  );
}
