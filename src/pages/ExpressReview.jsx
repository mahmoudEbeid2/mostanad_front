import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { CheckCheck, Loader2, Zap } from "lucide-react";
import Button from "../ui/Button";
import { getExpressToReview, markExpressReviewed } from "../services/apiIntake";
import { getCertificate } from "../services/apiCertificatesV2";
import { openEvidence, reviewCertificate } from "../services/apiWorkflow";
import useConfirm from "../hooks/useConfirm";
import { fmtDateTime, t } from "../i18n";

// "Express items to review": what urgent orders from the chat made — companies, brands,
// products, templates, certificate drafts — that nobody has checked yet. Open each one;
// "Checked" removes it from the list. Certificates: "Approve all" approves every draft of
// the order that has no blank left (one with a blank is refused and says which). 28 Nov prod test: only
// the drafts that passed their review and wait for approval — approving makes them final with their number.

const KIND = { company: t("expressReview.company"), brand: t("expressReview.brand"), product: t("expressReview.product"), certificate_type: t("expressReview.certificateType"), certificate_template: t("expressReview.certificateTemplate"), certificate: t("expressReview.certificate"), evidence: t("expressReview.evidenceIssuedCertificate"), reference_label: t("expressReview.referenceLabel") };
const ORDER = ["company", "brand", "certificate_type", "product", "reference_label", "certificate_template", "certificate", "evidence"];

export default function ExpressReview() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(null);
  const [confirm, confirmDialog] = useConfirm();
  const load = useCallback(() => getExpressToReview().then(setData).catch((e) => toast.error(e?.response?.data?.message || e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const checked = async (ids) => {
    setBusy(ids.join());
    try {
      await markExpressReviewed(ids);
      await load();
    } catch (e) {
      toast.error(e?.response?.data?.message || e.message);
    } finally {
      setBusy(null);
    }
  };
  const approveAll = async (order) => {
    const certs = order.items.filter((i) => i.entityType === "certificate");
    if (!(await confirm({ title: t("expressReview.approveAllTitle"), message: t("expressReview.approveAllMessage"), confirmLabel: t("reviewBar.approveAndFinalize") }))) return;
    setBusy(`approve-${order.batchId}`);
    const approved = [];
    const refused = [];
    for (const c of certs) {
      try {
        const cert = await getCertificate({}, c.entityId);
        if (cert.status === "final") approved.push(c.id);
        else if (cert.reviewStatus !== "awaiting_authorization") refused.push(`${c.name}: ${t("expressReview.notReviewedYet")}`);
        else {
          await reviewCertificate({}, c.entityId, { action: "authorize", expectedVersion: cert.currentVersion });
          approved.push(c.id);
        }
      } catch (e) {
        refused.push(`${c.name}: ${e.message}`);
      }
    }
    if (approved.length) await markExpressReviewed(approved).catch(() => {});
    if (refused.length) toast.error(t("expressReview.notApproved", { length: refused.length, join: refused.slice(0, 3).join(" · ") }), { duration: 8000 });
    if (approved.length) toast.success(t("expressReview.certificatesApproved", { length: approved.length }));
    setBusy(null);
    await load();
  };

  if (!data) return <Loader2 className="h-6 w-6 animate-spin text-gray-400" />;
  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-12" data-testid="express-review">
      {confirmDialog}
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
          <Zap className="h-6 w-6 text-violet-600" />{" "}{t("expressReview.expressRequestsNeedReview")}</h1>
        <p className="mt-1 text-sm text-gray-500">{t("expressReview.whatWasMadeFromThe")}</p>
      </div>
      {!data.orders.length && <p className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">{t("expressReview.nothingNeedsReview")}</p>}
      {data.orders.map((o) => {
        const certs = o.items.filter((i) => i.entityType === "certificate");
        const sorted = [...o.items].sort((a, b) => ORDER.indexOf(a.entityType) - ORDER.indexOf(b.entityType));
        return (
          <div key={o.batchId} className="space-y-3 rounded-2xl border border-violet-200 bg-white p-4" data-testid="express-order">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-gray-800">{t("expressReview.orderLine", { date: fmtDateTime(o.createdAt), count: o.items.length })}</p>
              <div className="flex gap-2">
                {certs.length > 0 && (
                  <Button className="!px-3 !py-1.5 text-xs" isLoading={busy === `approve-${o.batchId}`} disabled={!!busy} onClick={() => approveAll(o)} data-testid="express-approve-all">
                    <CheckCheck className="h-4 w-4" />{" "}{t("expressReview.approveAllCertificates", { length: certs.length })}</Button>
                )}
                <Button variant="secondary" className="!px-3 !py-1.5 text-xs" disabled={!!busy} onClick={() => checked(o.items.filter((i) => i.entityType !== "certificate").map((i) => i.id))}>{t("expressReview.markTheRestReviewed")}</Button>
              </div>
            </div>
            <ul className="divide-y divide-gray-100 text-sm">
              {sorted.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 py-1.5">
                  <span className="w-24 shrink-0 text-xs text-gray-500">{KIND[i.entityType] || i.entityType}</span>
                  <span className="min-w-0 flex-1 truncate">{i.name}</span>
                  {i.link &&
                    (i.link.startsWith("/api/") ? (
                      <button type="button" onClick={() => openEvidence(i.link).catch(() => {})} className="text-xs text-blue-700 hover:underline">{t("expressReview.openTheFile")}</button>
                    ) : (
                      <Link to={i.link} className="text-xs text-blue-700 hover:underline">{t("expressReview.open")}</Link>
                    ))}
                  <button type="button" disabled={!!busy} onClick={() => checked([i.id])} className="text-xs text-gray-500 hover:text-gray-900">{t("expressReview.reviewed")}</button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
