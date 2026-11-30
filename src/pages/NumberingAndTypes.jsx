// Certificates → Numbering & types (UI plan, Phase D/F): the company's certificate types and, per type,
// how its certificates are numbered. Any user of the company can change the numbering (no admin needed).
import CertificateTypes from "./CertificateTypes";
import NumberingTable from "../components/certificates/NumberingTable";
import NumberLog from "../components/certificates/NumberLog";
import useCompanyScope from "../hooks/useCompanyScope";
import { useAuth } from "../context/AuthContext";
import { hasPermission } from "../utils/permissions";

export default function NumberingAndTypes() {
  const { scope, companyId } = useCompanyScope();
  const { user } = useAuth();
  return (
    <div className="space-y-8">
      <CertificateTypes />
      {scope && companyId && <NumberingTable scope={scope} companyId={companyId} />}
      {scope && companyId && <NumberLog scope={scope} companyId={companyId} canManage={hasPermission(user, "update_certificate_templates")} />}
    </div>
  );
}
