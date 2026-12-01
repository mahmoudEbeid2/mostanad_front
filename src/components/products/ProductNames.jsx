import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { X } from "lucide-react";
import { listProductNames, rememberProductName, forgetProductName } from "../../services/apiWorkflow";
import { t } from "../../i18n";

// Other names of a product (retest 1 Dec): the names the search and the pasted lists find it by — Arabic
// ones too («اوليجوفيت» → OLIGOVET). Seen, added and removed here; never learned without a person.

export default function ProductNames({ companyId, productId, canEdit = false }) {
  const scope = { companyId };
  const [names, setNames] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setNames((await listProductNames({ companyId }, productId)).aliases || []);
    } catch {
      setNames([]);
    }
  }, [companyId, productId]);
  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    const name = text.trim();
    if (name.length < 2) return;
    setBusy(true);
    try {
      await rememberProductName(scope, productId, name);
      setText("");
      await load();
    } catch (e) {
      toast.error(e?.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id) => {
    setBusy(true);
    try {
      await forgetProductName(scope, productId, id);
      await load();
    } catch (e) {
      toast.error(e?.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };

  if (names === null) return null;
  return (
    <div data-testid="product-names">
      <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500">{t("productNames.title")}</label>
      <div className="flex flex-wrap items-center gap-1.5">
        {names.length === 0 && <span className="text-xs text-gray-500">{t("productNames.none")}</span>}
        {names.map((n) => (
          <span key={n.id} className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-800" dir="auto">
            {n.name}
            {canEdit && (
              <button type="button" disabled={busy} onClick={() => remove(n.id)} aria-label={t("productNames.remove", { name: n.name })} className="text-gray-400 hover:text-red-600">
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}
        {canEdit && (
          <span className="inline-flex items-center gap-1">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
              placeholder={t("productNames.placeholder")}
              dir="auto"
              className="w-40 rounded border border-gray-300 px-2 py-0.5 text-xs"
            />
            <button type="button" disabled={busy || text.trim().length < 2} onClick={add} className="rounded border border-teal-500 px-2 py-0.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50">
              {t("productNames.add")}
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
