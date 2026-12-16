/** Левая колонка экранов входа: иллюстрация доски из макета Login Page. */
export function BoardPreview() {
  return (
    <aside
      className="hidden flex-col justify-center gap-5 bg-accent px-8 py-10 lg:flex xl:px-12"
      aria-hidden
    >
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
          B
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-foreground">BoardFlow</p>
          <p className="text-[10px] font-medium tracking-wide text-muted-foreground">
            ДОСКА В РЕАЛЬНОМ ВРЕМЕНИ
          </p>
        </div>
        <p className="ml-auto flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs text-foreground shadow-sm">
          <span className="size-1.5 rounded-full bg-success" />
          Все сервисы работают
        </p>
      </div>

      <div className="rounded-2xl border bg-card p-4 shadow-lg">
        <div className="mb-3 flex items-center justify-between text-[10px] font-medium tracking-wide text-muted-foreground">
          <span>РАБОЧЕЕ ПРОСТРАНСТВО / СПРИНТ-42</span>
          <span>100%</span>
        </div>
        <div className="relative h-56">
          <svg
            className="absolute inset-0 h-full w-full text-primary"
            viewBox="0 0 320 220"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M150 92 C 185 92, 190 78, 210 88"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="3 4"
            />
          </svg>
          <div className="absolute left-0 top-0 w-[48%] -rotate-2 rounded-xl bg-sticky-yellow p-3 text-slate-900 shadow-sm">
            <p className="text-[10px] font-semibold tracking-wide text-slate-500">ИДЕЯ</p>
            <p className="mt-1 text-xs font-medium leading-snug">
              Собрать потоки событий в асинхронные воркеры
            </p>
          </div>
          <span className="absolute left-[36%] top-[34%] z-10 rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
            Marcus V.
          </span>
          <div className="absolute right-0 top-4 w-[46%] rotate-1 rounded-xl bg-sticky-purple p-3 text-slate-900 shadow-sm">
            <p className="text-[10px] font-semibold tracking-wide text-slate-500">СХЕМА API</p>
            <p className="mt-1 text-xs font-medium leading-snug">
              Собрать REST-контракты прямо с доски
            </p>
            <p className="mt-2 text-[10px] text-slate-600">Готово</p>
          </div>
          <div className="absolute bottom-8 left-0 w-[44%] rounded-lg bg-sticky-blue px-3 py-2 text-slate-900">
            <p className="text-xs font-medium">API-шлюз</p>
            <div className="mt-1.5 h-1.5 w-3/4 rounded-full bg-primary/70" />
            <p className="mt-1 text-[10px] text-slate-600">4 узла активны</p>
          </div>
          <span className="absolute bottom-10 left-[40%] z-10 rounded-full bg-generation px-2 py-0.5 text-[10px] font-medium text-generation-foreground">
            Priya (редактирует)
          </span>
          <div className="absolute bottom-0 right-0 w-[30%] rounded-xl bg-sticky-green p-2 text-slate-900 shadow-sm">
            <p className="text-[10px] font-medium leading-snug">Проверки перед выкладкой</p>
          </div>
        </div>
      </div>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="size-1.5 rounded-full bg-success" />
        Синхронизация: на доске 3 участника
      </p>
    </aside>
  );
}
