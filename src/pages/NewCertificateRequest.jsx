import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ClipboardList, FileUp, ListPlus, Search } from "lucide-react";
import CompanyPicker from "../components/certificates/CompanyPicker";
import RoleBanner from "../components/certificates/RoleBanner";
import RequestLines from "../components/requests/RequestLines";
import RequestSettings from "../components/requests/RequestSettings";
import { CODES, lineKey } from "../utils/requestLines";
import ProductSearchTab from "../components/requests/ProductSearchTab";
import PasteNamesTab from "../components/requests/PasteNamesTab";
import InvoiceTab from "../components/requests/InvoiceTab";
import useCompanyScope from "../hooks/useCompanyScope";
import { createCertificateRequest, getCompanyCertificateSettings, searchProducts } from "../services/apiWorkflow";
import { listTemplates } from "../services/apiCertificateTemplates";
import { getProductById } from "../services/apiProducts";
import { LANG, t } from "../i18n";

// /certificates/requests/new — ONE «New request» page (30 Nov): three ways in on the left (pick products from
// the database, paste names, upload an invoice) and, on the right, the request's lines and ONE set of settings.
// ?tab=invoice opens the invoice tab; ?products=<id>,<id> (Products → «Make certificates») pre-fills the lines.

const TABS = [
  ["pick", Search],
  ["paste", ListPlus],
  ["invoice", FileUp],
];
const EMPTY = { customer: { customerName: "", customerAddress: "", customerPhone: "" }, country: "", language: LANG === "ar" ? "en_ar" : "en", codes: CODES, issueDate: "", remember: false };

export default function NewCertificateRequest() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const scopeState = useCompanyScope();
  const { scope, companyId, companyName } = scopeState;
  const [tab, setTab] = useState(params.get("tab") || null);
  const [allLines, setLines] = useState([]);
  // the lines belong to the company they were picked for: another company starts empty
  const lines = allLines.filter((l) => l.companyId === companyId);
  const [settings, setSettings] = useState(EMPTY);
  const [perAll, setPerAll] = useState({});
  const [available, setAvailable] = useState({});
  const [sourceInvoiceId, setSourceInvoiceId] = useState(null);
  const [busy, setBusy] = useState(false);
  const linked = params.get("companyId");
  useEffect(() => {
    if (linked && !scopeState.isCompany && linked !== scopeState.companyId) scopeState.setCompanyId(linked);
  }, [linked]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (list) =>
    setLines((cur) => {
      const have = new Set(cur.map(lineKey));
      const mine = cur.filter((l) => l.companyId === companyId);
      return [...mine, ...list.map((l) => ({ ...l, companyId })).filter((l) => !have.has(lineKey(l)))];
    });
  const toggle = (line, adding) => (adding ? add([line]) : setLines((cur) => cur.filter((l) => l.productId !== line.productId)));
  // per company: its saved defaults, which types make one certificate for all lines, the default tab
  useEffect(() => {
    if (!scope || !companyId) return;
    getCompanyCertificateSettings(companyId, scope)
      .then((s) => {
        const d = s?.requestDefaults;
        setSettings(d ? { ...EMPTY, customer: { ...EMPTY.customer, ...(d.customer || {}) }, country: d.country || "", language: d.language || EMPTY.language, codes: d.codes?.length ? CODES.filter((c) => d.codes.includes(c)) : CODES } : EMPTY);
      })
      .catch(() => setSettings(EMPTY));
    listTemplates(scope, { limit: 100 })
      .then((r) => {
        const active = (r.templates || []).filter((x) => x.activeVersionId);
        setPerAll(Object.fromEntries(CODES.map((c) => [c, active.some((x) => x.certificateType?.code === c && x.scope === "per_invoice") && !active.some((x) => x.certificateType?.code === c && x.scope !== "per_invoice")])));
        setAvailable(Object.fromEntries(CODES.map((c) => [c, active.some((x) => x.certificateType?.code === c)])));
      })
      .catch(() => {});
    if (!params.get("tab"))
      searchProducts(scope, { q: "", limit: 1 })
        .then((d) => setTab((cur) => cur || (d.results.length ? "pick" : "paste")))
        .catch(() => setTab((cur) => cur || "paste"));
  }, [scope, companyId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Products → «Make certificates»: the chosen products are the first lines
  useEffect(() => {
    const ids = (params.get("products") || "").split(",").filter(Boolean).slice(0, 200);
    if (!ids.length || !companyId) return;
    Promise.all(ids.map((id) => getProductById(id).then((r) => r?.data?.product || r?.product).catch(() => null))).then((list) => {
      const found = list.filter(Boolean).map((p) => ({ productId: p.id, name: p.name, pack: p.packaging || null, status: "matched", source: "products", companyId }));
      add(found);
      const next = new URLSearchParams(params);
      next.delete("products");
      setParams(next, { replace: true });
    });
  }, [companyId]); // eslint-disable-line react-hooks/exhaustive-deps

  const fromInvoice = (list, inv) => {
    add(list);
    setSourceInvoiceId(inv.id);
    // what the invoice prints fills the settings only where they are empty
    setSettings((s) => ({
      ...s,
      country: s.country || inv.country || "",
      customer: { ...s.customer, customerName: s.customer.customerName || inv.header?.customerName || "", customerAddress: s.customer.customerAddress || inv.header?.customerAddress || "" },
    }));
  };

  const open = async () => {
    setBusy(true);
    try {
      const customer = Object.fromEntries(Object.entries(settings.customer).map(([k, v]) => [k, String(v || "").trim()]).filter(([, v]) => v));
      const body = {
        lines: lines.map((l) => ({ ...(l.productId ? { productId: l.productId } : { name: l.asked || l.name }), ...(l.pack ? { packing: l.pack } : {}), ...(l.lotNo?.trim() ? { lotNo: l.lotNo.trim() } : {}), ...(l.quantity ? { quantity: String(l.quantity) } : {}) })),
        certificateCodes: settings.codes,
        ...(settings.country ? { country: settings.country } : {}),
        ...(Object.keys(customer).length ? { customer } : {}),
        language: settings.language,
        ...(settings.issueDate ? { issueDate: settings.issueDate.slice(0, 10) } : {}),
        ...(sourceInvoiceId && lines.some((l) => l.source === "invoice") ? { sourceInvoiceId } : {}),
        rememberDefaults: settings.remember,
      };
      const r = await createCertificateRequest(scopeState.isCompany ? {} : { companyId }, body);
      navigate(`/certificates/requests/${r.request.id}${scopeState.isCompany ? "" : `?companyId=${companyId}`}`);
    } catch (e) {
      toast.error(e?.response?.data?.message || e.message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="new-request">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
          <ClipboardList className="h-6 w-6 text-teal-600" /> {t("certificateRequest.newCertificateRequest")}
        </h1>
      </div>
      <RoleBanner scope={scopeState} />
      {!scope ? (
        <div className="max-w-md">
          <CompanyPicker scope={scopeState} variant="field" />
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)]">
          <section className="rounded-2xl border border-gray-200 bg-white">
            <div role="tablist" aria-label={t("newRequest.waysIn")} className="flex border-b border-gray-100">
              {TABS.map(([k, Icon]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  onClick={() => setTab(k)}
                  className={`flex flex-1 items-center justify-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold ${tab === k ? "border-teal-600 text-teal-800" : "border-transparent text-gray-500 hover:text-gray-800"}`}
                  data-testid={`tab-${k}`}
                >
                  <Icon className="h-4 w-4" /> {t(`newRequest.tab.${k}`)}
                </button>
              ))}
            </div>
            <div className="p-4" role="tabpanel">
              {tab === "pick" && <ProductSearchTab scope={scope} companyId={companyId} companyName={companyName} lines={lines} onToggle={toggle} />}
              {tab === "paste" && <PasteNamesTab scope={scope} onAdd={add} />}
              {tab === "invoice" && <InvoiceTab scope={scope} onLines={fromInvoice} />}
            </div>
          </section>
          <div className="space-y-4">
            <RequestLines lines={lines} onChange={(next) => setLines(next.map((l) => ({ ...l, companyId })))} />
            <RequestSettings
              value={settings}
              onChange={setSettings}
              companyField={scopeState.isCompany ? null : <CompanyPicker scope={scopeState} variant="field" yours={false} labelClassName="text-sm font-semibold text-gray-800" />}
              companyName={companyName}
              perAll={perAll}
              available={available}
              lines={lines.length}
              busy={busy}
              onOpen={open}
            />
          </div>
        </div>
      )}
    </div>
  );
}
