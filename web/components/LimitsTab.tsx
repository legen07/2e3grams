"use client";

import { MACHINE_CONSTANTS } from "../lib/settings.ts";

export function LimitsTab() {
  return (
    <div>
      <div className="sec-k">
        Machine limits <span>/</span> read-only
      </div>
      <p className="sec-d">
        Behaviour baked into the source. Not env-configurable by design — these are the guarantees
        the guardrails and research loop are built on. Shown so the panel is the complete picture.
      </p>
      <table>
        <thead>
          <tr>
            <th>Constant</th>
            <th>Value</th>
            <th>Source</th>
            <th>What it bounds</th>
          </tr>
        </thead>
        <tbody>
          {MACHINE_CONSTANTS.map((c) => (
            <tr key={c.name}>
              <td>
                <div className="kn">{c.name}</div>
              </td>
              <td className="val">{c.value}</td>
              <td className="src">{c.source}</td>
              <td className="kd">{c.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
