"use client";

import { useState } from "react";
import type { CategoryView, KnobView } from "../lib/client.ts";
import { api } from "../lib/client.ts";

interface Props {
  category: CategoryView;
  onSaved: () => void;
  onRestart: (key: string) => void;
}

interface FieldState {
  draft: string;
  error?: string;
  saved?: boolean;
}

/** Pretty-prints a raw env value for the table (ms → seconds when ≥ 1s). */
function display(knob: KnobView, raw: string): string {
  if (!raw) return "—";
  if (knob.kind === "ms") {
    const n = Number(raw);
    if (Number.isFinite(n))
      return n >= 60_000
        ? `${(n / 60_000).toFixed(n % 60_000 ? 1 : 0)} min`
        : `${(n / 1000).toFixed(n % 1000 ? 1 : 0)} s`;
  }
  return raw;
}

function prettyDefault(knob: KnobView): string {
  return knob.default ? display(knob, knob.default) : "—";
}

export function KnobTable({ category, onSaved, onRestart }: Props) {
  const [fields, setFields] = useState<Record<string, FieldState>>({});

  const save = async (knob: KnobView, raw: string) => {
    try {
      await api(`/api/settings`, {
        method: "PUT",
        body: JSON.stringify({ updates: { [knob.key]: raw } }),
      });
      setFields((f) => ({ ...f, [knob.key]: { draft: "", saved: true } }));
      onSaved();
      onRestart(knob.key);
    } catch (err) {
      setFields((f) => ({
        ...f,
        [knob.key]: { draft: "", error: err instanceof Error ? err.message : String(err) },
      }));
    }
  };

  const setDraft = (key: string, draft: string) =>
    setFields((f) => ({
      ...f,
      [key]: { ...(f[key] ?? { draft: "" }), draft, error: undefined, saved: false },
    }));

  return (
    <div>
      <div className="sec-k">
        {category.label} <span>/</span> {category.knobs.length} knobs
      </div>
      <p className="sec-d">
        Settings — written to <code className="k2">cordis.yml</code>, validated against the bot’s
        Zod schema, applied on next start.
      </p>
      <table className="knob-table">
        <thead>
          <tr>
            <th>Knob</th>
            <th>Value</th>
            <th>Default</th>
          </tr>
        </thead>
        <tbody>
          {category.knobs.map((k) => {
            const st = fields[k.key];
            const isFlag = k.kind === "flag";
            const isEnum = k.kind === "enum";
            const isNumeric = k.kind === "int" || k.kind === "ms";
            const isSecret = k.sensitive;
            const draft = st?.draft ?? "";
            const shown = draft !== "" ? draft : k.value;

            return (
              <tr key={k.key}>
                <td>
                  <div className="kn">
                    {k.label}
                    {isSecret && <span className="badge">SECRET</span>}
                    {k.note && <span className="badge">CLAMPED</span>}
                  </div>
                  <div className="kd">
                    <code>{k.key}</code> — {k.description}
                  </div>
                  {k.note && <div className="note">{k.note}</div>}
                  {st?.error && <div className="err">✖ {st.error}</div>}
                  {st?.saved && !st.error && (
                    <div className="saved">✔ written — restart the bot to apply</div>
                  )}
                </td>
                <td>
                  {isFlag ? (
                    <div className="ctl">
                      <button
                        className={`tg ${k.value === "true" ? "on" : ""}`}
                        onClick={() => save(k, k.value === "true" ? "false" : "true")}
                      >
                        {k.value === "true" ? "ON" : "OFF"}
                      </button>
                    </div>
                  ) : isEnum ? (
                    <div className="ctl">
                      <select
                        className="sel"
                        value={shown}
                        onChange={(e) => save(k, e.target.value)}
                      >
                        {(k.enumValues ?? []).map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : isNumeric ? (
                    <Stepper knob={k} shown={shown} onSave={save} />
                  ) : (
                    <div className="ctl">
                      <input
                        className={`txt ${isSecret ? "secret" : ""}`}
                        type="text"
                        value={shown}
                        placeholder={isSecret ? "leave empty to keep current" : k.default}
                        onFocus={(e) => isSecret && e.target.select()}
                        onChange={(e) => setDraft(k.key, e.target.value)}
                        onBlur={() => draft !== "" && draft !== k.value && save(k, draft)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && draft !== "" && draft !== k.value)
                            save(k, draft);
                        }}
                      />
                    </div>
                  )}
                </td>
                <td className="default">{prettyDefault(k)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Stepper({
  knob,
  shown,
  onSave,
}: {
  knob: KnobView;
  shown: string;
  onSave: (knob: KnobView, raw: string) => void;
}) {
  const current = Number(shown) || 0;
  const step = knob.step ?? 1000;
  const min = knob.min ?? 0;
  const max = knob.max ?? Number.MAX_SAFE_INTEGER;
  const atFloor = current <= min;
  const atCeiling = current >= max;

  return (
    <div className="ctl">
      <div className="stepper">
        <button
          disabled={atFloor}
          onClick={() => onSave(knob, String(Math.max(min, current - step)))}
          aria-label={`decrease ${knob.key}`}
        >
          −
        </button>
        <div className="val">{display(knob, String(current))}</div>
        <button
          disabled={atCeiling}
          onClick={() => onSave(knob, String(Math.min(max, current + step)))}
          aria-label={`increase ${knob.key}`}
        >
          +
        </button>
      </div>
      {knob.unit && <span className="val u">{knob.unit}</span>}
    </div>
  );
}
