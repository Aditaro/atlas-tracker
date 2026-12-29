"use client";

import { Download } from "lucide-react";
import { useState } from "react";

/**
 * Downloads are ordinary links rather than client-side fetches so a large
 * personal export never has to be held twice in browser memory. Journals are
 * intentionally opt-in before a package is taken to an external model.
 */
export function ExportDataCard() {
  const [includeJournals, setIncludeJournals] = useState(false);
  const contextHref = `/api/export?${new URLSearchParams({
    format: "json",
    ...(includeJournals ? { includeJournals: "true" } : {}),
  })}`;

  return (
    <div className="mt-3 space-y-3">
      <a
        href={contextHref}
        download
        className="flex min-h-11 items-center gap-2 text-sm text-text-secondary hover:text-text"
      >
        <Download className="size-4" />
        Download analysis package (JSON)
      </a>
      <label className="flex items-start gap-2 text-xs text-text-muted">
        <input
          type="checkbox"
          checked={includeJournals}
          onChange={(event) => setIncludeJournals(event.target.checked)}
          className="mt-0.5 size-4"
        />
        <span>
          Include journals. Leave this off before sharing with a model unless
          each entry is relevant to the analysis.
        </span>
      </label>
      <a
        href="/api/export?format=csv"
        download
        className="flex min-h-11 items-center gap-2 text-sm text-text-secondary hover:text-text"
      >
        <Download className="size-4" />
        Download core data (CSV)
      </a>
    </div>
  );
}
