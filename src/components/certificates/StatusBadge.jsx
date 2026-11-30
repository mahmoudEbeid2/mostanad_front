import { t } from "../../i18n";
// One badge for every Certificates V2 lifecycle (plan §4): template versions,
// invoices, batches and certificates.
const STYLES = {
  // template version
  uploaded: "bg-gray-100 text-gray-700",
  converting: "bg-blue-50 text-blue-700",
  draft: "bg-amber-50 text-amber-800",
  preparing: "bg-blue-50 text-blue-700",
  ready: "bg-emerald-50 text-emerald-700",
  active: "bg-emerald-600 text-white",
  superseded: "bg-gray-100 text-gray-500",
  failed: "bg-red-50 text-red-700",
  // invoice
  extracting: "bg-blue-50 text-blue-700",
  review: "bg-amber-50 text-amber-800",
  generating: "bg-blue-50 text-blue-700",
  generated: "bg-emerald-50 text-emerald-700",
  partially_failed: "bg-orange-50 text-orange-800",
  // batch
  queued: "bg-gray-100 text-gray-700",
  running: "bg-blue-50 text-blue-700",
  done: "bg-emerald-50 text-emerald-700",
  // certificate (and its review step — one status everywhere: the badge says what the review bar says)
  final: "bg-emerald-600 text-white",
  approved: "bg-emerald-600 text-white",
  in_review: "bg-blue-50 text-blue-800",
  awaiting_authorization: "bg-violet-50 text-violet-800",
  returned: "bg-orange-50 text-orange-800",
  // task
  pending: "bg-gray-100 text-gray-700",
  processing: "bg-blue-50 text-blue-700",
  completed: "bg-emerald-50 text-emerald-700",
  archived: "bg-gray-100 text-gray-500",
  // catalogue version (plan.md §15)
  pages_ready: "bg-amber-50 text-amber-800",
  segmented: "bg-amber-50 text-amber-800",
  applied: "bg-emerald-50 text-emerald-700",
  extraction_failed: "bg-red-50 text-red-700",
};

const LABELS = {
  partially_failed: t("statusBadge.partiallyFailed"),
  extraction_failed: t("statusBadge.extractionFailed"),
  pages_ready: t("statusBadge.choosePages"),
  draft: t("reviewBar.draft"),
  approved: t("reviewBar.approved"),
  in_review: t("reviewBar.inReview"),
  awaiting_authorization: t("reviewBar.waitingForApproval"),
  returned: t("reviewBar.sentBackForChanges"),
};

export default function StatusBadge({ status, className = "" }) {
  if (!status) return null;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${STYLES[status] || "bg-gray-100 text-gray-700"} ${className}`}>
      {LABELS[status] || status}
    </span>
  );
}
