'use client'
import React, { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "../hooks/useTranslation";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";

type Phase = { labelKey: string; ms: number; scale: number; still: string };

// 4-7-8 stays the default. The other two are gentler options the person can choose.
// TODO(inti): confirm the alternative rhythms (4-6 and 4-4-4-4) with the professionals
// who advise the project before publishing.
const RHYTHMS: Record<string, { label: string; descKey: string; phases: Phase[] }> = {
  "478": {
    label: "4-7-8",
    descKey: "breathingDesc_478",
    phases: [
      { labelKey: "breatheIn", ms: 4000, scale: 1.25, still: "bg-sky-100" },
      { labelKey: "hold", ms: 7000, scale: 1.25, still: "bg-violet-100" },
      { labelKey: "breatheOut", ms: 8000, scale: 1, still: "bg-green-100" },
    ],
  },
  "46": {
    label: "4-6",
    descKey: "breathingDesc_46",
    phases: [
      { labelKey: "breatheIn", ms: 4000, scale: 1.25, still: "bg-sky-100" },
      { labelKey: "breatheOut", ms: 6000, scale: 1, still: "bg-green-100" },
    ],
  },
  box: {
    label: "4-4-4-4",
    descKey: "breathingDesc_box",
    phases: [
      { labelKey: "breatheIn", ms: 4000, scale: 1.25, still: "bg-sky-100" },
      { labelKey: "hold", ms: 4000, scale: 1.25, still: "bg-violet-100" },
      { labelKey: "breatheOut", ms: 4000, scale: 1, still: "bg-green-100" },
      { labelKey: "hold", ms: 4000, scale: 1, still: "bg-amber-100" },
    ],
  },
};
const DEFAULT_RHYTHM = "478";

type Status = "idle" | "running" | "paused" | "done";

/**
 * Breathing timer.
 * - Starts only when the person presses "Start" (no automatic start).
 * - Can be paused and resumed (WCAG 2.2.2).
 * - Does not close by itself at the end: it offers "Another round".
 * - Screen readers hear the phase ("Breathe in…") once per phase, not every second.
 * - With reduced motion the circle does not grow or shrink: its colour changes per phase.
 */
export default function BreathingTimer({ cycles = 3, titleId }: { cycles?: number; titleId?: string }) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();
  const rhythmSelectId = useId();
  const [rhythm, setRhythm] = useState(DEFAULT_RHYTHM);
  const phases = RHYTHMS[rhythm].phases;
  const [status, setStatus] = useState<Status>("idle");
  const [phase, setPhase] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [remaining, setRemaining] = useState(phases[0].ms);
  const phaseEnd = useRef(0);
  const circleRef = useRef<HTMLDivElement>(null);
  const [frozen, setFrozen] = useState<string | null>(null);

  useEffect(() => {
    if (status !== "running") return;
    phaseEnd.current = Date.now() + remaining;
    const tick = window.setInterval(() => {
      const left = phaseEnd.current - Date.now();
      if (left > 0) {
        setRemaining(left);
        return;
      }
      window.clearInterval(tick);
      if (phase < phases.length - 1) {
        setPhase(phase + 1);
        setRemaining(phases[phase + 1].ms);
      } else if (cycle + 1 < cycles) {
        setCycle(cycle + 1);
        setPhase(0);
        setRemaining(phases[0].ms);
      } else {
        setStatus("done");
      }
    }, 200);
    return () => window.clearInterval(tick);
    // `remaining` is read only when the phase starts or resumes, on purpose.
  }, [status, phase, cycle, cycles, phases]);

  function reset(next: Status, r = rhythm) {
    setFrozen(null);
    setPhase(0);
    setCycle(0);
    setRemaining(RHYTHMS[r].phases[0].ms);
    setStatus(next);
  }

  function pause() {
    const el = circleRef.current;
    setFrozen(el ? getComputedStyle(el).transform : null);
    setStatus("paused");
  }

  function resume() {
    setFrozen(null);
    setStatus("running");
  }

  const current = phases[phase];
  const active = status === "running" || status === "paused";

  let phaseText: string;
  if (status === "idle") phaseText = t("breathingIntro");
  else if (status === "done") phaseText = t("breathingFinished");
  else if (status === "paused") phaseText = t("breathingPaused");
  else phaseText = t(current.labelKey);

  let style: React.CSSProperties = {};
  if (!reduced) {
    if (status === "running") {
      style = { transform: `scale(${current.scale})`, transition: `transform ${remaining}ms cubic-bezier(0.4, 0, 0.2, 1)` };
    } else if (status === "paused") {
      style = { transform: frozen && frozen !== "none" ? frozen : `scale(${current.scale})`, transition: "none" };
    } else {
      style = { transform: "scale(1)", transition: "transform 600ms ease-out" };
    }
  }

  const control =
    status === "idle"
      ? { label: t("breathingStart"), action: () => setStatus("running") }
      : status === "running"
      ? { label: t("breathingPause"), action: pause }
      : status === "paused"
      ? { label: t("breathingResume"), action: resume }
      : { label: t("breathingAgain"), action: () => reset("running") };

  const circleColour =
    reduced && active ? current.still : "bg-gradient-to-br from-pink-300 via-yellow-50 to-green-200";

  return (
    <div className="flex flex-col items-center justify-center gap-6 pb-2 pt-2">
      <div className="max-w-md text-center">
        <h2 id={titleId} className="mb-2 text-xl font-bold text-pink-800">
          {t("breathingTitle", { rhythm: RHYTHMS[rhythm].label })}
        </h2>
        <p className="text-base leading-relaxed text-blue-900">{t(RHYTHMS[rhythm].descKey)}</p>
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor={rhythmSelectId} className="text-sm font-medium text-gray-800">
          {t("breathingRhythm")}
        </label>
        <select
          id={rhythmSelectId}
          value={rhythm}
          disabled={active}
          onChange={(e) => {
            setRhythm(e.target.value);
            reset("idle", e.target.value);
          }}
          className="rounded border border-gray-500 bg-white px-2 py-1 text-gray-900"
        >
          {Object.keys(RHYTHMS).map((key) => (
            <option key={key} value={key}>
              {t(`rhythm_${key}`)}
            </option>
          ))}
        </select>
      </div>

      {/* Caja fija de 240 px: el círculo mide 192 px y al inhalar crece al 125% (240 px),
          así nunca invade el selector de ritmo ni los bordes del diálogo. */}
      <div className="flex h-60 w-60 items-center justify-center">
      <div
        ref={circleRef}
        className={`flex h-48 w-48 flex-col items-center justify-center rounded-full shadow-xl ${circleColour}`}
        style={style}
      >
        {/* Live region: only the phase is announced, once per phase. */}
        <p aria-live="polite" className="mb-2 px-4 text-center text-2xl tracking-wide text-fuchsia-900">
          {phaseText}
        </p>
        {active && (
          // role="timer" is not announced by default: the seconds stay silent.
          <span role="timer" className="mt-1 text-lg tabular-nums text-blue-900">
            {Math.ceil(remaining / 1000)}{"\u00a0"}s
          </span>
        )}
      </div>
      </div>

      {active && (
        <p className="text-base font-medium tracking-wide text-blue-800">
          {t("cycleOf", { n: cycle + 1, total: cycles })}
        </p>
      )}

      {/* One button whose label changes, so keyboard focus is never lost. */}
      <button type="button" onClick={control.action} className="min-h-11 rounded-full bg-blue-800 px-6 py-2 font-semibold text-white">
        {control.label}
      </button>

      <p className="max-w-xs text-center text-sm text-blue-800">{t("breathingTip")}</p>
    </div>
  );
}
