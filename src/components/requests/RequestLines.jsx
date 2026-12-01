import { ArrowUp, Trash2, X } from "lucide-react";
import { t } from "../../i18n";
import { lineKey } from "../../utils/requestLines";

// New request page, right column: «In this request · N» — the ordered lines from every tab (picked products,
// pasted names, an invoice's lines). A name in several packs waits here with one button per pack; it never
// blocks the other lines (an unresolved one is opened as a line to choose on the request page).


// the candidates are one name in several packs (a pack to pick) — else close names to choose from (retest 1 Dec)
const baseName = (n) => String(n || "").toLowerCase().replace(/\s*\d[\d.,]*\s*(ml|l|lt|ltr|g|kg|mg|cc|لتر|مل)\s*$/i, "").replace(/[^\p{L}\p{N}]+/gu, "");
const packsOfOneName = (list) => (list || []).length > 0 && new Set(list.map((c) => baseName(c.name))).size === 1;

export default function RequestLines({ lines, onChange }) {
  const move = (i) => {
    if (i === 0) return;
    const next = lines.slice();
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    onChange(next);
  };
  const remove = (i) => onChange(lines.filter((_, j) => j !== i));
  const set = (i, patch) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const choose = (i, c) => set(i, { productId: c.id, name: c.name, pack: c.packaging || lines[i].pack || null, status: "matched", candidates: [] });

  return (
    <section className="rounded-2xl border border-gray-200 bg-white" data-testid="request-lines">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <h2 className="font-semibold text-gray-900">{t("newRequest.inThisRequest", { count: lines.length })}</h2>
        {lines.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-red-700" data-testid="lines-clear">
            <Trash2 className="h-3.5 w-3.5" /> {t("newRequest.clear")}
          </button>
        )}
      </div>
      {!lines.length ? (
        <p className="px-4 py-6 text-center text-sm text-gray-500">{t("newRequest.noLinesYet")}</p>
      ) : (
        <ol className="max-h-[26rem] divide-y divide-gray-100 overflow-y-auto">
          {lines.map((l, i) => (
            <li key={lineKey(l) + i} className={`flex items-start gap-2 px-3 py-2 text-sm ${l.status && l.status !== "matched" ? "bg-amber-50/60" : ""}`} data-testid="request-line" data-status={l.status || "matched"}>
              <span className="w-5 pt-0.5 text-end text-xs text-gray-400">{i + 1}</span>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate font-medium text-gray-900" dir="auto">
                  {l.name || l.asked}
                  {l.pack && <span className="ms-1.5 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold text-gray-700">{l.pack}</span>}
                </p>
                {l.status && l.status !== "matched" && (
                  <div className="space-y-1">
                    <p className="text-xs text-amber-900">
                      {l.status === "ambiguous" && l.candidates?.length ? t(packsOfOneName(l.candidates) ? "newRequest.whichPack" : "newRequest.didYouMean", { name: l.asked || l.name }) : l.status === "new_pack" ? t("newRequest.packNotFound", { pack: l.pack || "—" }) : t("newRequest.notFound", { name: l.asked || l.name })}
                    </p>
                    {l.candidates?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {l.candidates.slice(0, 6).map((c) => (
                          <button key={c.id} type="button" onClick={() => choose(i, c)} className="rounded-full border border-teal-500 bg-white px-2 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-50" data-testid="line-candidate">
                            {packsOfOneName(l.candidates) ? c.packaging || c.name : [c.name, c.packaging].filter(Boolean).join(" · ")}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <input
                  value={l.lotNo || ""}
                  onChange={(e) => set(i, { lotNo: e.target.value })}
                  placeholder={t("newRequest.batchOptional")}
                  aria-label={t("newRequest.batchFor", { name: l.name || l.asked })}
                  dir="ltr"
                  className="w-40 rounded border border-gray-200 px-2 py-0.5 text-xs"
                />
              </div>
              <button type="button" onClick={() => move(i)} disabled={i === 0} aria-label={t("newRequest.moveUp", { n: i + 1 })} className="p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30">
                <ArrowUp className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => remove(i)} aria-label={t("newRequest.remove", { n: i + 1 })} className="p-1 text-gray-400 hover:text-red-600" data-testid="line-remove">
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
