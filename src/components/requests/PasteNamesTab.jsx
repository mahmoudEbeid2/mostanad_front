import { useState } from "react";
import toast from "react-hot-toast";
import Button from "../../ui/Button";
import { previewRequestLines } from "../../services/apiWorkflow";
import { t } from "../../i18n";

// New request page, «Paste names»: the request's own matching (name AND pack) runs before the request opens;
// the lines land in «In this request» — a name in several packs waits there with its pack buttons and never
// blocks the other lines.

export default function PasteNamesTab({ scope, onAdd }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      const rows = await previewRequestLines(scope, text);
      onAdd(rows.map((r) => ({ productId: r.productId || null, name: r.name || r.asked, asked: r.asked, pack: r.pack, status: r.status, candidates: r.candidates || [], source: "paste" })));
      const unclear = rows.filter((r) => r.status !== "matched").length;
      toast.success(t("newRequest.pastedAdded", { count: rows.length }) + (unclear ? ` ${t("newRequest.pastedUnclear", { count: unclear })}` : ""));
      setText("");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3" data-testid="paste-names">
      <p className="text-sm text-gray-600">{t("certificateRequest.noInvoicePasteTheProduct")}</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} dir="ltr" placeholder={"ADD-E120\nOLIGOVET 100 mL\nH-DURIN"} className="w-full rounded-lg border border-gray-300 p-3 font-mono text-sm" aria-label={t("certificateRequest.productNames")} />
      <Button onClick={add} isLoading={busy} disabled={!text.trim()} data-testid="paste-add">
        {t("newRequest.matchAndAdd")}
      </Button>
    </div>
  );
}
