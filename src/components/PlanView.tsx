import { CalendarDays, Flag, ListChecks, Target } from "lucide-react";
import { useEffect, useState } from "react";
import { useDocument } from "../data/store";
import type { Attachment, PlanWeek, Race } from "../data/types";
import { longDate, relDays, today } from "../lib/dates";
import {
  sessionsOf,
  shortDay,
  totalSessions,
  weekMonday,
  weekRange,
} from "../lib/plans";
import { MonthCalendar } from "./MonthCalendar";
import { Attachments } from "./Attachments";

const labelOf = (title: string) =>
  title.replace(/^settimana\s*\d+\s*[·:–-]?\s*/i, "");

/**
 * Una scheda da seguire: settimane con le date, sedute nei loro giorni, spunte.
 * Due viste: per settimane e calendario del mese.
 */
export function PlanView({
  plan,
  done,
  canTick,
  onToggle,
  preview,
  skipped,
  focus,
}: {
  plan: {
    weeks: PlanWeek[];
    start?: string;
    objective?: string;
    goal?: string;
    raceId?: string;
    files?: Attachment[];
  };
  done: Set<string>;
  canTick: boolean;
  onToggle: (key: string) => void;
  preview?: boolean; // modello dell'allenatore: niente spunte né avanzamento
  skipped?: Set<string>; // sedute saltate
  focus?: string; // seduta da mostrare subito (es. aperta dalla schermata Oggi)
}) {
  const race = useDocument<Race>("races", plan.raceId);
  const [view, setView] = useState<"settimane" | "calendario">("settimane");
  const [flash, setFlash] = useState<string | undefined>(focus);
  const t = today();
  const all = sessionsOf(plan);
  const pct = Math.round((done.size / Math.max(1, totalSessions(plan))) * 100);
  const thisWeek = plan.start
    ? plan.weeks.findIndex(
        (_, wi) =>
          weekMonday(plan.start!, wi) <= t &&
          t < weekMonday(plan.start!, wi + 1),
      )
    : -1;
  const next = all.find(
    (s) => s.date && s.date >= t && !done.has(s.key) && !skipped?.has(s.key),
  );

  // dal calendario alla seduta nella vista per settimane
  useEffect(() => {
    if (!flash || view !== "settimane") return;
    const go = setTimeout(
      () =>
        document
          .getElementById(`s-${flash}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      350,
    );
    const timer = setTimeout(() => setFlash(undefined), 2600);
    return () => {
      clearTimeout(go);
      clearTimeout(timer);
    };
  }, [flash, view]);

  return (
    <div className="plan-view">
      <div className="plan-facts">
        {plan.objective && (
          <span>
            <Target /> {plan.objective}
          </span>
        )}
        {race && (
          <span>
            <Flag /> {race.title}, {longDate(race.date)}
          </span>
        )}
        {plan.start && <span>dal {longDate(plan.start)}</span>}
      </div>
      {plan.goal && <p className="notes">{plan.goal}</p>}
      <Attachments files={plan.files} />
      {!preview && (
        <div className="plan-progress">
          <span className="progress big">
            <i style={{ width: `${pct}%` }} />
          </span>
          <small>
            {done.size} di {totalSessions(plan)} sedute fatte ({pct}%)
          </small>
        </div>
      )}
      {!preview && next?.date && (
        <div className="next-session">
          <small>Prossima seduta · {relDays(next.date)}</small>
          <b>{next.text}</b>
          <span>{longDate(next.date)}</span>
        </div>
      )}
      {plan.start && (
        <div className="segmented small" role="tablist">
          <button
            role="tab"
            className={view === "settimane" ? "on" : ""}
            onClick={() => setView("settimane")}
          >
            <ListChecks /> Settimane
          </button>
          <button
            role="tab"
            className={view === "calendario" ? "on" : ""}
            onClick={() => setView("calendario")}
          >
            <CalendarDays /> Calendario
          </button>
        </div>
      )}

      {view === "calendario" && plan.start ? (
        <MonthCalendar
          startMonth={(t >= plan.start ? t : plan.start).slice(0, 7)}
          events={all
            .filter((s) => s.date)
            .map((s) => ({
              id: s.key,
              date: s.date!,
              label: s.text,
              sub: `Settimana ${s.wi + 1}${done.has(s.key) ? " · fatta" : skipped?.has(s.key) ? " · saltata" : ""}`,
              tone: done.has(s.key) ? "fatta" : "seduta",
            }))}
          legend={[
            { tone: "seduta", label: "Da fare" },
            { tone: "fatta", label: "Fatta" },
          ]}
          onPick={(key) => {
            setView("settimane");
            setFlash(key);
          }}
          empty="Nessuna seduta in questo mese."
        />
      ) : (
        plan.weeks.map((w, wi) => {
          const items = all.filter((s) => s.wi === wi);
          const wDone = items.filter((s) => done.has(s.key)).length;
          const label = labelOf(w.title);
          return (
            <section
              key={wi}
              className={`plan-week ${wi === thisWeek ? "current" : ""}`}
            >
              <h3>
                <span>
                  Settimana {wi + 1}
                  {plan.start && <em>{weekRange(plan.start, wi)}</em>}
                  {wi === thisWeek && <i className="now">questa settimana</i>}
                </span>
                <small>
                  {preview
                    ? `${items.length} sedute`
                    : `${wDone}/${items.length}`}
                </small>
              </h3>
              {label && <p className="week-note">{label}</p>}
              {items.map((s) => (
                <label
                  key={s.key}
                  id={`s-${s.key}`}
                  className={`check-item ${s.date === t ? "today" : ""} ${flash === s.key ? "flash" : ""}`}
                >
                  {!preview && (
                    <input
                      type="checkbox"
                      checked={done.has(s.key)}
                      disabled={!canTick}
                      onChange={() => onToggle(s.key)}
                    />
                  )}
                  {s.date ? (
                    <b className="when">
                      {s.date === t ? "Oggi" : shortDay(s.date)}
                    </b>
                  ) : s.day != null ? (
                    <b className="when">
                      {["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"][s.day]}
                    </b>
                  ) : null}
                  <span
                    className={
                      done.has(s.key)
                        ? "done"
                        : skipped?.has(s.key)
                          ? "skipped"
                          : ""
                    }
                  >
                    {s.text}
                    {!done.has(s.key) && skipped?.has(s.key) && (
                      <i className="skip-tag">saltata</i>
                    )}
                  </span>
                </label>
              ))}
            </section>
          );
        })
      )}
    </div>
  );
}
