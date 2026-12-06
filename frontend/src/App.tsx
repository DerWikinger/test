import type { ReactElement } from "react";

export default function App(): ReactElement {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-16 text-slate-900">
      <div className="mx-auto max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-orange-600">
          Пульс
        </p>
        <h1 className="mt-4 text-4xl font-semibold sm:text-5xl">
          Заявки без потерь
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">
          Один канал для заявок с сайта. Без таблиц, потерянных писем и ручной
          сверки.
        </p>
      </div>
    </main>
  );
}
