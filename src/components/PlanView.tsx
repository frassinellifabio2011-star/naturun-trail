import { CalendarDays, Ellipsis, Flag, ListChecks, Repeat2, SkipForward, Target, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useDocument } from "../data/store";
import type { AltKind, Assigned, Attachment, PlanWeek, Race } from "../data/types";
import { longDate, relDays, today } from "../lib/dates";
import {
  ALT_KINDS,
  altLabel,
  changesText,
  sessionsOf,
  shortDay,
  stateOf,
  type SessionState,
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
  onMark,
  preview,
  marks,
  own,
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
  onMark?: (key: string, state: SessionState, alt?: { kind: AltKind; note?: string }) => void;
  preview?: boolean; // modello dell'allenatore: niente spunte né avanzamento
  marks?: Pick<Assigned, "done" | "skipped" | "alt">; // sedute fatte, saltate o sostituite
  own?: boolean; // è la mia scheda: i tasti della prossima seduta sono già aperti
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
  const state = (key: string) => (marks ? stateOf(marks, key) : undefined);
  const next = all.find((s) => s.date && s.date >= t && !state(s.key));
  const changes = marks ? changesText({ ...marks, weeks: plan.weeks }) : "";
  // seduta con i tasti aperti: quella toccata, altrimenti la prima ancora da fare
  const [picked, setPicked] = useState<string | null | undefined>(focus);
  const openKey = picked !== undefined ? picked : own ? all.find((s) => !state(s.key))?.key : undefined;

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
            {done.size} di {totalSessions(plan)} sedute fatte ({pct}%){changes && ` · ${changes}`}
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
              sub: `Settimana ${s.wi + 1}${state(s.key) === "altro" ? ` · fatto altro: ${altLabel(marks!.alt![s.key].kind)}` : state(s.key) ? ` · ${state(s.key)}` : ""}`,
              tone: ["fatta", "altro"].includes(state(s.key) ?? "") ? "fatta" : "seduta",
            }))}
          legend={[
            { tone: "seduta", label: "Da fare" },
            { tone: "fatta", label: "Fatta" },
          ]}
          onPick={(key) => {
            setView("settimane");
            setFlash(key);
            setPicked(key);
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
              {items.map((s) => {
                const st = state(s.key);
                const alt = st === "altro" ? marks?.alt?.[s.key] : undefined;
                const opened = canTick && openKey === s.key;
                return (
                  <div
                    key={s.key}
                    id={`s-${s.key}`}
                    className={`plan-row ${s.date === t ? "today" : ""} ${flash === s.key ? "flash" : ""}`}
                  >
                    <div className="plan-row-head">
                      <label className="check-item">
                        {!preview && (
                          <input
                            type="checkbox"
                            checked={done.has(s.key)}
                            disabled={!canTick}
                            onChange={() => onMark?.(s.key, st === "fatta" ? undefined : "fatta")}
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
                        <span className={st === "fatta" ? "done" : st ? "skipped" : ""}>
                          {s.text}
                          {st === "saltata" && <i className="skip-tag">saltata</i>}
                        </span>
                      </label>
                      {canTick && !preview && (
                        <button
                          className="icon-btn plan-more"
                          aria-label={`Altre scelte per ${s.text}`}
                          aria-expanded={opened}
                          onClick={() => setPicked(opened ? null : s.key)}
                        >
                          <Ellipsis />
                        </button>
                      )}
                    </div>
                    {alt && (
                      <p className="alt-done">
                        <Repeat2 />
                        <span>
                          <b>Fatto altro: {altLabel(alt.kind)}</b>
                          {alt.note}
                        </span>
                      </p>
                    )}
                    {opened && (
                      <RowActions
                        key={`${s.key}-${st ?? ""}`}
                        state={st}
                        alt={alt}
                        onMark={(next, a) => {
                          onMark?.(s.key, next, a);
                          setPicked(next ? undefined : s.key);
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </section>
          );
        })
      )}
    </div>
  );
}

/** I tasti sotto una seduta: salta, oppure racconta cosa hai fatto al suo posto */
function RowActions({
  state,
  alt,
  onMark,
}: {
  state: SessionState;
  alt?: { kind: AltKind; note?: string };
  onMark: (state: SessionState, alt?: { kind: AltKind; note?: string }) => void;
}) {
  const [form, setForm] = useState(false);
  const [kind, setKind] = useState<AltKind | undefined>(alt?.kind);
  const [note, setNote] = useState(alt?.note ?? "");
  if (form)
    return (
      <div className="alt-form">
        <b>Cosa hai fatto al suo posto?</b>
        <div className="chips-pick wrap" role="group" aria-label="Allenamento alternativo">
          {ALT_KINDS.map((k) => (
            <button key={k.id} type="button" className={kind === k.id ? "on" : ""} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
              {k.label}
            </button>
          ))}
        </div>
        <textarea
          rows={2}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          className="note-box"
          aria-label="Nota per l’allenatore"
          placeholder="Nota per l’allenatore (facoltativa): es. 1 ora di bici, facile"
        />
        <div className="plan-row-actions">
          <button className="btn small ghost" onClick={() => setForm(false)}>
            Annulla
          </button>
          <button className="btn small" disabled={!kind} onClick={() => kind && onMark("altro", { kind, note })}>
            Salva
          </button>
        </div>
      </div>
    );
  return (
    <div className="plan-row-actions">
      {state && (
        <button className="btn small ghost" onClick={() => onMark(undefined)}>
          <Undo2 /> Rimetti da fare
        </button>
      )}
      {!state && (
        <button className="btn small ghost" onClick={() => onMark("saltata")}>
          <SkipForward /> Salta allenamento
        </button>
      )}
      {state !== "fatta" && (
        <button className="btn small ghost" onClick={() => setForm(true)}>
          <Repeat2 /> {state === "altro" ? "Modifica" : "Ho fatto altro"}
        </button>
      )}
    </div>
  );
}
