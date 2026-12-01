import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Check, Loader2, Plus, Search } from "lucide-react";
import { searchProducts, rememberProductName } from "../../services/apiWorkflow";
import { createProduct } from "../../services/apiProducts";
import { fmtDate, t } from "../../i18n";

// New request page, «Pick products»: the one product search (GET /products/search — the assistant uses the
// same one). A name is one result with one button per pack («+ 1 L», «+ 100 mL»; ✓ when added, click again
// removes). Keyboard: ↑/↓ move, Enter adds the only pack (or focuses the pack buttons), Esc clears.
// A pick found by a similar spelling or an ingredient offers «Remember '<q>' as a name for <product>» —
// an explicit click only. Nothing found → «Add it as a new product», added to the request.

const FILTERS = [
  ["all", {}],
  ["oral", { form: "oral" }],
  ["injectable", { form: "injectable" }],
  ["noCertificate", { hasCertificate: false }],
];
const REASON_STYLE = { exact: "bg-emerald-50 text-emerald-800", nopunct: "bg-emerald-50 text-emerald-700", alias: "bg-sky-50 text-sky-800", translit: "bg-amber-50 text-amber-800", name: "bg-gray-100 text-gray-700", similar: "bg-amber-50 text-amber-800", ingredient: "bg-violet-50 text-violet-800", recent: "bg-gray-100 text-gray-600" };
const FORM_STYLE = { oral: "bg-teal-600", injectable: "bg-rose-600" };
const DEBOUNCE_MS = 200;

export default function ProductSearchTab({ scope, companyId, companyName, lines, onToggle }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [offer, setOffer] = useState(null); // { q, productId, name }
  const [creating, setCreating] = useState(null); // { name, pack, form }
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!scope) return undefined;
    const mine = ++seq.current;
    const timer = setTimeout(() => {
      setLoading(true);
      searchProducts(scope, { q: q.trim(), ...FILTERS.find(([k]) => k === filter)[1], limit: 30 })
        .then((d) => {
          if (mine !== seq.current) return;
          setData(d);
          setActive(0);
        })
        .catch((e) => mine === seq.current && toast.error(e.message))
        .finally(() => mine === seq.current && setLoading(false));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [scope, q, filter]);

  const added = new Set(lines.filter((l) => l.productId).map((l) => l.productId));
  const results = data?.results || [];
  const toggle = (r, p) => {
    const adding = !added.has(p.productId);
    onToggle({ productId: p.productId, name: r.name, pack: p.pack, status: "matched", source: "pick" }, adding);
    // a name the search found by its spelling or an ingredient: offer to remember what was typed (never automatic)
    if (adding && q.trim().length >= 2 && ["similar", "ingredient", "translit"].includes(r.reason)) setOffer({ q: q.trim(), productId: p.productId, name: r.name });
  };
  const remember = async () => {
    try {
      await rememberProductName(scope, offer.productId, offer.q);
      toast.success(t("newRequest.remembered", { q: offer.q, name: offer.name }));
    } catch (e) {
      toast.error(e.message);
    }
    setOffer(null);
  };
  const onKey = (e) => {
    if (e.key === "Escape") {
      setQ("");
      return;
    }
    if (!results.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.min(results.length - 1, Math.max(0, active + (e.key === "ArrowDown" ? 1 : -1)));
      setActive(next);
      listRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const r = results[active];
      if (!r) return;
      if (r.packs.length === 1) toggle(r, r.packs[0]);
      else listRef.current?.querySelector(`[data-index="${active}"] [data-pack]`)?.focus();
    }
  };
  const create = async () => {
    try {
      const res = await createProduct({ companyId, name: creating.name.trim(), packaging: creating.pack.trim() || null, physicalForm: creating.form.trim() || null });
      const p = res?.data?.product || res?.product || res?.data;
      if (!p?.id) throw new Error(t("errors.failedToSave"));
      onToggle({ productId: p.id, name: p.name, pack: p.packaging || null, status: "matched", source: "new" }, true);
      toast.success(t("newRequest.productAdded", { name: p.name }));
      setCreating(null);
      setQ("");
    } catch (e) {
      toast.error(e?.response?.data?.message || e.message);
    }
  };

  return (
    <div className="space-y-3" data-testid="pick-products">
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKey}
          placeholder={t("newRequest.searchPlaceholder")}
          aria-label={t("newRequest.searchPlaceholder")}
          className="w-full rounded-xl border border-gray-300 py-3 pe-10 ps-11 text-base focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-100"
          data-testid="product-search"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="product-search-results"
          aria-activedescendant={results[active] ? `psr-${active}` : undefined}
        />
        {loading && <Loader2 className="absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-gray-400" />}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {FILTERS.map(([k]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`rounded-full border px-3 py-1 ${filter === k ? "border-teal-600 bg-teal-600 text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"}`} data-testid={`filter-${k}`}>
            {t(`newRequest.filter.${k}`)}
          </button>
        ))}
        {data && <span className="ms-auto text-gray-500" data-testid="search-count">{q.trim() ? t("newRequest.found", { count: data.total }) : t("newRequest.recent")}</span>}
      </div>

      {offer && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900" data-testid="remember-offer">
          <span>{t("newRequest.rememberOffer", { q: offer.q, name: offer.name })}</span>
          <button type="button" onClick={remember} className="rounded-md bg-sky-700 px-2 py-1 font-semibold text-white hover:bg-sky-800">{t("newRequest.remember")}</button>
          <button type="button" onClick={() => setOffer(null)} className="text-sky-800 hover:underline">{t("newRequest.notNow")}</button>
        </div>
      )}

      {data && !results.length && q.trim() && !creating && (
        <div className="rounded-xl border border-dashed border-gray-300 p-4 text-sm text-gray-700" data-testid="search-empty">
          <p>{t("newRequest.nothingMatches", { company: companyName || "—", q: q.trim() })}</p>
          <button type="button" onClick={() => setCreating({ name: q.trim(), pack: "", form: "" })} className="mt-2 inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline" data-testid="add-new-product">
            <Plus className="h-4 w-4" /> {t("newRequest.addAsNewProduct")}
          </button>
        </div>
      )}
      {creating && (
        <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/50 p-3 text-sm" data-testid="new-product-form">
          <p className="font-semibold text-gray-900">{t("newRequest.newProduct")}</p>
          <p className="text-xs text-gray-600">{t("newRequest.newProductHint")}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <input value={creating.name} onChange={(e) => setCreating({ ...creating, name: e.target.value })} placeholder={t("newRequest.productName")} aria-label={t("newRequest.productName")} className="rounded-lg border border-gray-300 px-2 py-1.5" />
            <input value={creating.pack} onChange={(e) => setCreating({ ...creating, pack: e.target.value })} placeholder={t("newRequest.packPlaceholder")} aria-label={t("newRequest.pack")} className="rounded-lg border border-gray-300 px-2 py-1.5" />
            <input value={creating.form} onChange={(e) => setCreating({ ...creating, form: e.target.value })} placeholder={t("newRequest.formPlaceholder")} aria-label={t("newRequest.form")} className="rounded-lg border border-gray-300 px-2 py-1.5" />
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={creating.name.trim().length < 2} onClick={create} className="rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40">{t("newRequest.createAndAdd")}</button>
            <button type="button" onClick={() => setCreating(null)} className="text-gray-600 hover:underline">{t("common.cancel")}</button>
          </div>
        </div>
      )}

      <ul ref={listRef} id="product-search-results" role="listbox" className="max-h-[32rem] divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200 bg-white" hidden={!results.length}>
        {results.map((r, i) => (
          <li key={r.key} id={`psr-${i}`} role="option" aria-selected={i === active} data-index={i} onMouseEnter={() => setActive(i)} className={`flex gap-3 px-3 py-2.5 ${i === active ? "bg-teal-50/60" : ""}`} data-testid="search-result">
            <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold uppercase text-white ${FORM_STYLE[r.form] || "bg-gray-400"}`} title={r.form ? t(`newRequest.filter.${r.form}`) : undefined}>
              {(r.form ? t(`newRequest.formShort.${r.form}`) : "·").slice(0, 3)}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-gray-900" dir="auto">{r.name}</span>
                {r.brand && <span className="text-xs text-gray-500">{r.brand}</span>}
                {r.physicalForm && <span className="text-xs text-gray-500">· {r.physicalForm}</span>}
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${REASON_STYLE[r.reason] || ""}`} data-testid="match-reason" data-reason={r.reason}>
                  {t(`newRequest.reason.${r.reason}`)}
                  {r.alias ? ` · ${r.alias}` : ""}
                </span>
              </div>
              {r.ingredients && <p className="truncate text-xs text-gray-600" dir="auto" title={r.ingredients}>{r.ingredients}</p>}
              {r.certificates?.length > 0 && (
                <div className="flex flex-wrap gap-1" data-testid="existing-certificates">
                  {r.certificates.slice(0, 8).map((c) => (
                    <span key={`${c.productId}-${c.type}`} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${c.expired ? "bg-red-100 text-red-800" : c.status === "approved" ? "bg-emerald-50 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>
                      {c.type}
                      {r.packs.length > 1 && c.pack ? ` ${c.pack}` : ""} · {c.validTo ? t(c.expired ? "newRequest.expired" : "newRequest.validTo", { date: fmtDate(c.validTo) }) : t(`newRequest.certStatus.${c.status}`)}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap content-start justify-end gap-1">
              {r.packs.map((p) => {
                const on = added.has(p.productId);
                return (
                  <button
                    key={p.productId}
                    type="button"
                    data-pack={p.productId}
                    onClick={() => toggle(r, p)}
                    aria-pressed={on}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${on ? "border-teal-600 bg-teal-600 text-white" : "border-teal-500 text-teal-800 hover:bg-teal-50"}`}
                    data-testid="add-pack"
                  >
                    {on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {p.pack || t("newRequest.add")}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-gray-400">{t("newRequest.keyboardHint")}</p>
    </div>
  );
}
