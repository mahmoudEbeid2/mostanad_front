// 28 Nov prod test: the numbers given (GET /companies/:id/numbering/log), a number given by mistake voided
// (POST /companies/:id/numbering/void { number, reason }) — it stays in the log and is never given again —
// and the company's approval rule (PUT /companies/:id/certificate-settings { separateReviewer }).
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Ban, ListOrdered } from "lucide-react";
import apiClient from "../../services/apiClient";
import Spinner from "../../ui/Spinner";
import useConfirm from "../../hooks/useConfirm";
import { fmtDateTime, t } from "../../i18n";

const errText = (e) => e?.response?.data?.message || e.message;

export default function NumberLog({ scope, companyId, canManage }) {
  const [rows, setRows] = useState(null);
  const [settings, setSettings] = useState(null);
  const [voiding, setVoiding] = useState(null); // { number, reason }
  const [busy, setBusy] = useState(false);
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    try {
      const [log, s] = await Promise.all([apiClient.get(`/companies/${companyId}/numbering/log`, { params: scope }), apiClient.get(`/companies/${companyId}/certificate-settings`, { params: scope })]);
      setRows(log.data?.data?.numbers || []);
      setSettings(s.data?.data || null);
    } catch (e) {
      toast.error(errText(e));
      setRows([]);
    }
  }, [companyId, scope]);
  useEffect(() => {
    load();
  }, [load]);

  const setSeparate = async (value) => {
    setBusy(true);
    try {
      const r = await apiClient.put(`/companies/${companyId}/certificate-settings`, { separateReviewer: value }, { params: scope });
      setSettings(r.data?.data || null);
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const doVoid = async () => {
    if (!(await confirm({ title: t("numberLog.voidTitle", { number: voiding.number }), message: t("numberLog.voidMessage"), confirmLabel: t("numberLog.void"), tone: "danger" }))) return;
    setBusy(true);
    try {
      await apiClient.post(`/companies/${companyId}/numbering/void`, { number: voiding.number, reason: voiding.reason.trim() }, { params: scope });
      toast.success(t("numberLog.voided", { number: voiding.number }));
      setVoiding(null);
      await load();
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!rows) return <Spinner />;
  const effective = settings?.effective ?? true;
  return (
    <section className="space-y-3" data-testid="number-log">
      {confirmDialog}
      <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
        <ListOrdered className="h-5 w-5" /> {t("numberLog.title")}
      </h2>
      <label className="flex items-center gap-2 text-sm text-gray-800">
        <input type="checkbox" checked={effective} disabled={!canManage || busy} onChange={(e) => setSeparate(e.target.checked)} data-testid="separate-reviewer" />
        {t("numberLog.separateReviewer")}
        {settings?.separateReviewer === null && <span className="text-xs text-gray-500">{t("numberLog.separateReviewerDefault")}</span>}
      </label>
      {!rows.length ? (
        <p className="text-sm text-gray-500">{t("numberLog.none")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2 text-start">{t("numberLog.number")}</th>
                <th className="px-3 py-2 text-start">{t("numberLog.type")}</th>
                <th className="px-3 py-2 text-start">{t("numberLog.given")}</th>
                <th className="px-3 py-2 text-start">{t("numberLog.state")}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => (
                <tr key={r.number} className={r.voidedAt ? "text-gray-400" : ""}>
                  <td className={`px-3 py-1.5 font-mono ${r.voidedAt ? "line-through" : ""}`}>{r.number}</td>
                  <td className="px-3 py-1.5">{r.certCode || "—"}</td>
                  <td className="px-3 py-1.5">{fmtDateTime(r.createdAt)}</td>
                  <td className="px-3 py-1.5">{r.voidedAt ? t("numberLog.voidedOn", { date: fmtDateTime(r.voidedAt), reason: r.voidReason || "—" }) : t("numberLog.inUse")}</td>
                  <td className="px-3 py-1.5 text-end">
                    {!r.voidedAt && canManage && (
                      <button type="button" className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline" onClick={() => setVoiding({ number: r.number, reason: "" })} data-testid="void-number">
                        <Ban className="h-3.5 w-3.5" /> {t("numberLog.void")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {voiding && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm">
          <span className="font-mono">{voiding.number}</span>
          <input value={voiding.reason} onChange={(e) => setVoiding({ ...voiding, reason: e.target.value })} placeholder={t("numberLog.why")} className="min-w-[16rem] flex-1 rounded border border-red-300 px-2 py-1" />
          <button type="button" disabled={!voiding.reason.trim() || busy} onClick={doVoid} className="rounded-lg bg-red-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-40">
            {t("numberLog.void")}
          </button>
          <button type="button" onClick={() => setVoiding(null)} className="text-xs text-gray-600 hover:underline">
            {t("common.cancel")}
          </button>
        </div>
      )}
    </section>
  );
}
