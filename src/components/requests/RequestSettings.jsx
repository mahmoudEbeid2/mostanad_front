import { useMemo } from "react";
import countryList from "react-select-country-list";
import { ArrowRight } from "lucide-react";
import Button from "../../ui/Button";
import DateInput from "../../ui/DateInput";
import { localizeCountries, t } from "../../i18n";
import { CODES, certificateCount } from "../../utils/requestLines";

// New request page, right column: «Request settings» — one set for every way in (picked, pasted, invoice).
// Saved on the request (customer, destination, language, types, issue date); «Remember for <company>»
// makes them the company's defaults here.

export default function RequestSettings({ value, onChange, companyField, companyName, perAll, available, lines, busy, onOpen }) {
  const countries = useMemo(() => localizeCountries(countryList().getData()), []);
  const set = (patch) => onChange({ ...value, ...patch });
  const setCustomer = (patch) => set({ customer: { ...value.customer, ...patch } });
  const count = certificateCount(lines, value.codes, perAll);
  const input = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm";
  return (
    <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 text-sm" data-testid="request-settings">
      <h2 className="font-semibold text-gray-900">{t("newRequest.settings")}</h2>
      {companyField}
      <div className="space-y-2">
        <p className="font-semibold text-gray-800">{t("newRequest.customer")}</p>
        <input value={value.customer.customerName} onChange={(e) => setCustomer({ customerName: e.target.value })} placeholder={t("certificateRequest.customerName")} aria-label={t("certificateRequest.customerName")} className={input} />
        <input value={value.customer.customerAddress} onChange={(e) => setCustomer({ customerAddress: e.target.value })} placeholder={t("certificateRequest.customerAddress")} aria-label={t("certificateRequest.customerAddress")} className={input} />
        <input value={value.customer.customerPhone} onChange={(e) => setCustomer({ customerPhone: e.target.value })} placeholder={t("certificateRequest.customerPhone")} aria-label={t("certificateRequest.customerPhone")} className={input} />
      </div>
      <label className="block">
        <span className="font-semibold text-gray-800">{t("certificateRequest.destinationCountry")}</span>
        <select value={value.country} onChange={(e) => set({ country: e.target.value })} className={`mt-1 bg-white ${input}`} data-testid="settings-country">
          <option value="">—</option>
          {countries.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label} ({c.value})
            </option>
          ))}
        </select>
      </label>
      <div>
        <p className="font-semibold text-gray-800">{t("certificateRequest.outputLanguage")}</p>
        <div className="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("certificateRequest.outputLanguage")}>
          {[
            ["en", t("certificateRequest.languageEn")],
            ["ar", t("certificateRequest.languageAr")],
            ["en_ar", t("newRequest.languageBoth")],
          ].map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={value.language === k} onClick={() => set({ language: k })} className={`rounded-lg border px-3 py-1 ${value.language === k ? "border-teal-600 bg-teal-50 text-teal-800" : "border-gray-300 text-gray-600"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="font-semibold text-gray-800">{t("certificateRequest.certificates")}</p>
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          {CODES.map((c) => {
            const on = value.codes.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => set({ codes: on ? value.codes.filter((x) => x !== c) : CODES.filter((x) => x === c || value.codes.includes(x)) })}
                className={`rounded-lg border px-2 py-1.5 text-start ${on ? "border-teal-600 bg-teal-50 text-teal-900" : "border-gray-300 text-gray-600"}`}
                data-testid={`settings-type-${c}`}
              >
                <span className="font-semibold">{c}</span>
                <span className="block text-[11px] text-gray-500">{available[c] === false ? t("newRequest.noTemplateYet") : perAll[c] ? t("newRequest.oneForAll") : t("newRequest.onePerProduct")}</span>
              </button>
            );
          })}
        </div>
      </div>
      <label className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-gray-800">{t("newRequest.issueDate")}</span>
        <DateInput value={value.issueDate} onChange={(v) => set({ issueDate: v || "" })} ariaLabel={t("newRequest.issueDate")} testId="settings-issue-date" />
        <span className="text-xs text-gray-500">{t("newRequest.issueDateHint")}</span>
      </label>
      <label className="flex items-center gap-2 text-gray-700">
        <input type="checkbox" checked={value.remember} onChange={(e) => set({ remember: e.target.checked })} data-testid="settings-remember" />
        {t("newRequest.rememberFor", { company: companyName || "—" })}
      </label>
      <div className="space-y-2 border-t border-gray-100 pt-3">
        <p className="text-gray-700" data-testid="request-summary">
          {t("newRequest.summary", { products: t("newRequest.products", { count: lines }), certificates: t("newRequest.certificatesN", { count }), codes: value.codes.join(", ") || "—" })}
        </p>
        <Button onClick={onOpen} isLoading={busy} disabled={!lines || !value.codes.length} className="w-full justify-center" data-testid="request-open">
          {t("newRequest.open")} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
        </Button>
      </div>
    </section>
  );
}
