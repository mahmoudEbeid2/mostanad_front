import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { FileText, Loader2 } from "lucide-react";
import Button from "../../ui/Button";
import { uploadInvoice, getInvoice } from "../../services/apiInvoices";
import { waitForTask } from "../../services/apiCertificatesV2";
import { useAiStatus } from "../../context/AiStatusContext";
import { limitBytes, tooBig } from "../../utils/uploadLimits";
import { t } from "../../i18n";
import { invoiceLines } from "../../utils/requestLines";

// New request page, «Upload invoice»: the invoice is uploaded and read as before, but its lines land in THIS
// request (right column) and the request's settings are the right column's — the destination and customer the
// invoice prints fill those fields only when they are empty. The invoice stays in Invoices as a record.

const MAX_BYTES = limitBytes("invoice");

export default function InvoiceTab({ scope, onLines }) {
  const { available: aiAvailable } = useAiStatus();
  const [file, setFile] = useState(null);
  const [over, setOver] = useState(false);
  const [state, setState] = useState(null); // null | "reading" | { invoiceId, manual? }
  const pick = (f) => {
    if (!f) return;
    const big = tooBig(f, "invoice");
    if (big) toast.error(big);
    setFile(f);
  };
  const read = async () => {
    setState("reading");
    try {
      const { invoiceId, taskId } = await uploadInvoice(scope, { file, extract: aiAvailable });
      if (taskId) await waitForTask(taskId, { timeoutMs: 300_000 });
      const inv = await getInvoice(scope, invoiceId);
      const lines = invoiceLines(inv);
      onLines(lines, inv);
      setState({ invoiceId, manual: !lines.length });
      if (lines.length) toast.success(t("newRequest.invoiceRead", { count: lines.length }));
      setFile(null);
    } catch (e) {
      toast.error(e.message);
      setState(null);
    }
  };
  return (
    <div className="space-y-3" data-testid="upload-invoice">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          pick(e.dataTransfer.files?.[0]);
        }}
        className={`flex min-h-56 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-10 text-center transition-colors ${over ? "border-blue-500 bg-blue-50" : "border-blue-300 hover:border-blue-500"}`}
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-blue-50">
          <FileText className="h-6 w-6 text-blue-600" />
        </span>
        {file ? (
          <span className="font-semibold text-gray-900">
            {file.name} <span className="font-normal text-gray-500">({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
          </span>
        ) : (
          <span className="font-semibold text-gray-900">
            {t("invoiceUploadPanel.drop")} <span className="text-blue-600">{t("invoiceUploadPanel.browse")}</span>
          </span>
        )}
        <span className="text-sm text-gray-500">{t("invoiceUploadPanel.dropHint")}</span>
        <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} data-testid="invoice-file" />
      </label>
      {!aiAvailable && <p className="text-xs text-amber-800">{t("invoiceUploadPanel.noAiHint")}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={read} isLoading={state === "reading"} disabled={!file || file.size > MAX_BYTES || state === "reading"} data-testid="invoice-read">
          {t("newRequest.readInvoice")}
        </Button>
        {state === "reading" && (
          <span className="inline-flex items-center gap-1.5 text-sm text-gray-600">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("newRequest.readingInvoice")}
          </span>
        )}
        {state?.invoiceId && (
          <Link to={`/invoices/${state.invoiceId}`} className="text-sm text-blue-700 hover:underline">
            {state.manual ? t("newRequest.invoiceNoLines") : t("newRequest.openInvoice")}
          </Link>
        )}
      </div>
    </div>
  );
}
