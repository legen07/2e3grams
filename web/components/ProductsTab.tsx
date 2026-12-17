"use client";

import { useState } from "react";
import { api, type Product } from "../lib/client.ts";

interface Props {
  products: Product[];
  onChanged: () => void;
}

export function ProductsTab({ products, onChanged }: Props) {
  const [name, setName] = useState("");
  const [blurb, setBlurb] = useState("");
  const [link, setLink] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});

  const add = async () => {
    setError(null);
    try {
      await api("/api/products", {
        method: "POST",
        body: JSON.stringify({
          name,
          blurb,
          link: link || null,
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      setName("");
      setBlurb("");
      setLink("");
      setTags("");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div>
      <div className="sec-k">
        Product catalog <span>/</span> live
      </div>
      <p className="sec-d">
        The catalog the planner sees. The persona rules limit it to one product per conversation,
        mentioned only when the problem genuinely fits — the catalog itself never pitches.
      </p>
      <div className="data-form">
        <div className="fld">
          <label htmlFor="p-name">Name</label>
          <input
            id="p-name"
            className="txt"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="fld" style={{ flex: 2 }}>
          <label htmlFor="p-blurb">Blurb — what problem it solves</label>
          <input
            id="p-blurb"
            className="txt"
            value={blurb}
            onChange={(e) => setBlurb(e.target.value)}
          />
        </div>
        <div className="fld">
          <label htmlFor="p-link">Link</label>
          <input
            id="p-link"
            className="txt"
            placeholder="optional"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </div>
        <div className="fld">
          <label htmlFor="p-tags">Topic tags</label>
          <input
            id="p-tags"
            className="txt"
            placeholder="comma separated"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
        </div>
        <div className="actions">
          <button className="btn" disabled={!name.trim() || !blurb.trim()} onClick={add}>
            Add product
          </button>
        </div>
      </div>
      {error && <div className="err">✖ {error}</div>}
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>State</th>
          </tr>
        </thead>
        <tbody>
          {products.length === 0 ? (
            <tr>
              <td colSpan={2} className="kd">
                No products yet — the planner sees “(no products in the catalog yet)”.
              </td>
            </tr>
          ) : (
            products.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="kn">
                    {p.name} <span className="src">#{p.id}</span>
                    {p.link && <span className="src"> · {p.link}</span>}
                  </div>
                  <div className="kd">{p.blurb}</div>
                  {p.tags.length > 0 && (
                    <div className="kd">
                      <code>topics: {p.tags.join(", ")}</code>
                    </div>
                  )}
                </td>
                <td>
                  <div className="row-actions">
                    <button
                      className={`mini ${p.active ? "on" : ""}`}
                      onClick={() =>
                        api("/api/products", {
                          method: "PATCH",
                          body: JSON.stringify({ name: p.name, active: !p.active }),
                        })
                          .then(onChanged)
                          .catch((err) => {
                            setRowError((r) => ({
                              ...r,
                              [p.name]:
                                err instanceof Error ? err.message : String(err),
                            }));
                            setTimeout(() => {
                              setRowError((r) => {
                                const next = { ...r };
                                delete next[p.name];
                                return next;
                              });
                            }, 5000);
                          })
                      }
                    >
                      {p.active ? "active" : "paused"}
                    </button>
                    <button
                      className="mini danger"
                      onClick={() =>
                        api(`/api/products?name=${encodeURIComponent(p.name)}`, {
                          method: "DELETE",
                        })
                          .then(onChanged)
                          .catch((err) => {
                            setRowError((r) => ({
                              ...r,
                              [p.name]:
                                err instanceof Error ? err.message : String(err),
                            }));
                            setTimeout(() => {
                              setRowError((r) => {
                                const next = { ...r };
                                delete next[p.name];
                                return next;
                              });
                            }, 5000);
                          })
                      }
                    >
                      Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      {Object.entries(rowError).map(([name, message]) => (
        <div key={name} className="err">
          ✖ {name}: {message}
        </div>
      ))}
    </div>
  );
}
