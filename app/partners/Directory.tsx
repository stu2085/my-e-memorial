"use client";
import { useState } from "react";
import { groups, partnerWebsite, type Listing } from "../../lib/partners";
export default function Directory({ entries }: { entries: Listing[] }) {
  const [state, setState] = useState(""),
    [group, setGroup] = useState("");
  const shown = entries.filter(
    (p) => (!state || state === p.state) && (!group || p.category === group),
  );
  return (
    <>
      <div className="partnerFilters">
        <label>
          Category
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">All categories</option>
            {Object.entries(groups)
              .filter(([k]) => entries.some((p) => p.category === k))
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
        </label>
        <label>
          State
          <select value={state} onChange={(e) => setState(e.target.value)}>
            <option value="">All states</option>
            {Array.from(new Set(entries.map((p) => p.state)))
              .sort()
              .map((s) => (
                <option key={s}>{s}</option>
              ))}
          </select>
        </label>
        <button
          onClick={() => {
            setGroup("");
            setState("");
          }}
        >
          Clear filters
        </button>
      </div>
      <p role="status">
        {shown.length === 0
          ? "No organizations match these filters."
          : shown.length + " organization" + (shown.length === 1 ? "" : "s")}
      </p>
      {Object.entries(groups).map(([k, title]) => {
        const rows = shown.filter((p) => p.category === k);
        return rows.length ? (
          <section key={k}>
            <h2>{title}</h2>
            <div className="partnerCards">
              {rows.map((p) => (
                <article key={JSON.stringify([p.name, p.city, p.state])}>
                  <p>
                    {p.city}, {p.state}
                  </p>
                  <h3>{p.name}</h3>
                  <div>{p.description}</div>
                  {partnerWebsite(p.website) && (
                    <a
                      href={p.website}
                      rel="noopener noreferrer"
                      target="_blank"
                      aria-label={
                        "Visit " + p.name + " website (opens in a new tab)"
                      }
                    >
                      Visit website ↗
                    </a>
                  )}
                </article>
              ))}
            </div>
          </section>
        ) : null;
      })}
    </>
  );
}
