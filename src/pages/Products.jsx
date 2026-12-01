import AiAction from "../ui/AiAction";
import { useState, useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import CertificateDataFields from "../components/certificates/CertificateDataFields";
import { getProducts, createProduct, updateProduct, deleteProduct, getProductById, extractProductAi, getTaskStatus } from "../services/apiProducts";
import { getCompanies } from "../services/apiCompanies";
import { getBrands } from "../services/apiBrands";
import { getCategories } from "../services/apiCategories";
import { Package, Search, Filter, Plus, Edit2, Trash2, X, Sparkles, Copy, RefreshCw, Link2, AlertTriangle, Files, FileCheck2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import CopyToBrandModal from "../components/products/CopyToBrandModal";
import SourceDiffModal from "../components/products/SourceDiffModal";
import { useAuth } from "../context/AuthContext";
import { isCompanyUser, hasPermission } from "../utils/permissions";
import ProductNames from "../components/products/ProductNames";
import ReharvestButton from "../components/intake/ReharvestButton";
import Button from "../ui/Button";
import Input from "../ui/Input";
import toast from "react-hot-toast";
import ProductFieldSource from "../components/ProductFieldSource";
import CatalogueSearch from "../components/catalogues/CatalogueSearch";
import { categoryOptions } from "../utils/categoryOptions";
import { fmtDate, t } from "../i18n";
import useCompanyScope from "../hooks/useCompanyScope";

export default function Products() {
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Search & Filters
  const [searchTerm, setSearchTerm] = useState("");
  // the company comes from the one switcher in the header (UI plan, Phase G); a company account is scoped by the server
  const companyScope = useCompanyScope();
  const filterCompany = companyScope.isCompany ? "" : companyScope.companyId || "";
  const [filterBrand, setFilterBrand] = useState("");
  
  // Dropdown Data
  const [companies, setCompanies] = useState([]);
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("add"); // "add" | "edit" | "view"
  const [currentProduct, setCurrentProduct] = useState(null);
  // stable scope for the certificate data section (a new object each render would refetch it)
  const certCompanyId = currentProduct?.companyId;
  const certScope = useMemo(() => (certCompanyId ? { companyId: certCompanyId } : null), [certCompanyId]);
  const [searchParams, setSearchParams] = useSearchParams();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [extractionMode, setExtractionMode] = useState("manual"); // "manual" | "ai"
  const [isExtractingAi, setIsExtractingAi] = useState(false);
  
  // Form State
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState({
    name: "", gtin: "", categoryId: "", companyId: "", brandId: "", rawText: "",
    description: "", indications: "", physicalForm: "", appearance: "",
    dosage: "", mixingInstructions: "", withdrawalPeriod: "",
    contraindications: "", storage: "", packaging: "", registrationNumber: "",
    origin: "", producer: "", activeIngredients: [], targetSpecies: [], userSafety: []
  });
  const [modalBrands, setModalBrands] = useState([]);
  // Copy to another brand: the products being copied (one or several), the copy whose diff is open, the list selection
  const { user } = useAuth();
  const isSystem = !(isCompanyUser(user) || user?.isCompany);
  const [copyFor, setCopyFor] = useState(null);
  // 30 Nov: «Make certificates» opens the New request page with the chosen products as its lines
  const makeCertificates = (list) => {
    const company = list[0]?.companyId;
    navigate(`/certificates/requests/new?tab=pick&products=${list.map((p) => p.id).join(",")}${company && !companyScope.isCompany ? `&companyId=${company}` : ""}`);
  };
  const navigate = useNavigate();
  const [diffFor, setDiffFor] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const toggleSelected = (id) =>
    setSelected((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const afterCopy = (out) => {
    setCopyFor(null);
    setSelected(new Set());
    fetchProducts();
    if (out?.product) openViewModal(out.product);
  };

  // Init Data
  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      const [compRes, catRes] = await Promise.all([
        getCompanies({ limit: 100 }),
        getCategories({ limit: 100 })
      ]);
      if (compRes.status === "success") setCompanies(compRes.data.companies || []);
      if (catRes.status === "success") setCategories(catRes.data.categories || []);
      fetchProducts();
    } catch (error) {
      toast.error(t("products.failedToLoadInitialData"));
    }
  };

  // Fetch Products (Triggered on mount, search, or filter changes)
  const fetchProducts = async () => {
    try {
      setIsLoading(true);
      const params = { limit: 50 };
      if (searchTerm) params.search = searchTerm;
      if (filterCompany) params.companyId = filterCompany;
      if (filterBrand) params.brandId = filterBrand;

      const res = await getProducts(params);
      if (res.status === "success") {
        setProducts(res.data.products || []);
      }
    } catch (error) {
      toast.error(t("products.failedToLoadProducts"));
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch brands for main filter when filterCompany changes
  useEffect(() => {
    if (!filterCompany) {
      setBrands([]);
      setFilterBrand("");
      return;
    }
    const fetchBrandsForFilter = async () => {
      try {
        const res = await getBrands(filterCompany);
        if (res.status === "success") {
          setBrands(res.data.brands || []);
        }
      } catch (error) {}
    };
    fetchBrandsForFilter();
  }, [filterCompany]);

  // Fetch brands for Modal when formData.companyId changes
  useEffect(() => {
    if (!formData.companyId) {
      setModalBrands([]);
      setFormData(prev => ({ ...prev, brandId: "" }));
      return;
    }
    const fetchBrandsForModal = async () => {
      try {
        const res = await getBrands(formData.companyId);
        if (res.status === "success") {
          setModalBrands(res.data.brands || []);
        }
      } catch (error) {}
    };
    fetchBrandsForModal();
  }, [formData.companyId]);

  // Handle Search Debounce (Optional but good UX)
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchProducts();
    }, 500);
    return () => clearTimeout(delayDebounceFn);
  }, [searchTerm, filterCompany, filterBrand]);

  // Modal Handlers
  const openAddModal = () => {
    setModalMode("add");
    setExtractionMode("manual");
    setCurrentStep(1);
    setFormData({ 
      name: "", gtin: "", categoryId: "", companyId: "", brandId: "", rawText: "",
      description: "", indications: "", physicalForm: "", appearance: "",
      dosage: "", mixingInstructions: "", withdrawalPeriod: "",
      contraindications: "", storage: "", packaging: "", registrationNumber: "",
      origin: "", producer: "", activeIngredients: [], targetSpecies: [], userSafety: []
    });
    setCurrentProduct(null);
    setIsModalOpen(true);
  };

  // /products?edit=<id> (the certificate completeness view links here) opens that product's editor
  const editId = searchParams.get("edit");
  useEffect(() => {
    if (!editId) return;
    getProductById(editId)
      .then((res) => res?.data?.product && openEditModal(res.data.product))
      .catch(() => toast.error(t("products.productNotFound")))
      .finally(() => setSearchParams({}, { replace: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const openEditModal = (product) => {
    setModalMode("edit");
    setCurrentStep(1);
    setFormData({
      name: product.name || "",
      gtin: product.gtin || product.productCode || "",
      categoryId: product.categoryId || "",
      companyId: product.companyId || "",
      brandId: product.brandId || "",
      description: product.description || "",
      indications: product.indications || "",
      physicalForm: product.physicalForm || "",
      appearance: product.appearance || "",
      dosage: product.dosage || "",
      mixingInstructions: product.mixingInstructions || "",
      withdrawalPeriod: product.withdrawalPeriod || "",
      contraindications: product.contraindications || "",
      storage: product.storage || "",
      packaging: product.packaging || "",
      registrationNumber: product.registrationNumber || "",
      origin: product.origin || "",
      producer: product.producer || "",
      activeIngredients: product.activeIngredients || [],
      targetSpecies: product.targetSpecies || [],
      userSafety: product.userSafety || []
    });
    setCurrentProduct(product);
    setIsModalOpen(true);
  };

  const openViewModal = async (product) => {
    setModalMode("view");
    setFormData({
      name: product.name || "",
      gtin: product.gtin || "",
      categoryId: product.categoryId || "",
      companyId: product.companyId || "",
      brandId: product.brandId || ""
    });
    setCurrentProduct(product);
    setIsModalOpen(true);

    try {
      const res = await getProductById(product.id);
      if (res.status === "success" && res.data?.product) {
        setCurrentProduct(res.data.product);
      }
    } catch (error) {
      toast.error(t("products.failedToFetchLatestProduct"));
    }
  };

  const closeModal = () => setIsModalOpen(false);

  const handleSave = async (e) => {
    e.preventDefault();
    // the manual form has 4 steps: a submit before the last one (Enter in a field) moves on instead of saving
    if (!(modalMode === "add" && extractionMode === "ai") && currentStep < 4) {
      setCurrentStep(currentStep + 1);
      return;
    }

    if (modalMode === "add" && extractionMode === "ai") {
      if (!formData.rawText.trim() || !formData.companyId) {
        toast.error(t("products.rawTextAndCompanyAre"));
        return;
      }
      try {
        setIsExtractingAi(true);
        const payload = {
          rawText: formData.rawText,
          companyId: formData.companyId,
          brandId: formData.brandId || null,
          categoryId: formData.categoryId || null
        };
        const res = await extractProductAi(payload);
        const taskId = res.data.taskId;
        toast.success(t("products.aiExtractionStartedPleaseWait"));
        
        // Poll for status
        const interval = setInterval(async () => {
          try {
            const statusRes = await getTaskStatus(taskId);
            const status = statusRes.data.task.status;
            if (status === "completed") {
              clearInterval(interval);
              setIsExtractingAi(false);
              toast.success(t("products.aiSuccessfullyExtractedAndSaved"));
              fetchProducts();
              closeModal();
            } else if (status === "failed") {
              clearInterval(interval);
              setIsExtractingAi(false);
              toast.error(t("products.aiExtractionFailed"));
            }
          } catch (err) {
            console.error("Polling error", err);
          }
        }, 3000);
      } catch (err) {
        toast.error(err.response?.data?.message || t("products.failedToStartAiExtraction"));
        setIsExtractingAi(false);
      }
      return;
    }

    if (!formData.name.trim() || !formData.companyId) {
      toast.error(t("products.nameAndCompanyAreRequired"));
      return;
    }

    try {
      setIsSubmitting(true);
      const payload = { ...formData };
      
      // Cleanup payload
      payload.productCode = payload.gtin || null;
      delete payload.gtin;
      
      if (!payload.categoryId) payload.categoryId = null;
      if (!payload.brandId) payload.brandId = null;
      
      // Clean empty arrays
      payload.targetSpecies = payload.targetSpecies.filter(Boolean);
      payload.userSafety = payload.userSafety.filter(Boolean);
      payload.activeIngredients = payload.activeIngredients.filter(a => a.name && a.concentration);
      
      // Clean empty strings to null
      Object.keys(payload).forEach(key => {
        if (payload[key] === "") payload[key] = null;
      });

      if (modalMode === "add") {
        await createProduct(payload);
        toast.success(t("products.productCreatedSuccessfully"));
      } else {
        await updateProduct(currentProduct.id, payload);
        toast.success(t("products.productUpdatedSuccessfully"));
      }
      closeModal();
      fetchProducts();
    } catch (error) {
      toast.error(error.response?.data?.message || t("products.operationFailed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(t("products.areYouSureYouWant"))) return;

    try {
      setIsLoading(true);
      await deleteProduct(id);
      toast.success(t("products.productDeletedSuccessfully"));
      fetchProducts();
    } catch (error) {
      toast.error(error.response?.data?.message || t("products.failedToDeleteProduct"));
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto pb-12 relative">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">{t("products.products")}</h1>
          <p className="text-gray-500 mt-1">{t("products.manageYourProductsDatabase")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {/* a company account: its stored files read again, its products filled (system users: on the companies page) */}
          {!isSystem && <ReharvestButton companyId={user?.companyId || user?.id} />}
          <Button variant="secondary" onClick={() => navigate("/products/import")} data-testid="products-from-files">
            <Files className="w-5 h-5 me-2" />{t("products.addProductsFromFiles")}</Button>
          <Button className="shrink-0" onClick={openAddModal}>
            <Plus className="w-5 h-5 me-2" />{t("products.addProduct")}</Button>
        </div>
      </div>

      {/* Catalogue full-text search (backend plan.md §15.6) */}
      <div className="mb-6">
        <CatalogueSearch />
      </div>

      {/* Filters & Search */}
      <div className="bg-white p-4 rounded-t-2xl border-x border-t border-gray-200 flex flex-col md:flex-row gap-4 justify-between items-center">
        <div className="relative w-full md:w-96 shrink-0">
          <Search className="w-5 h-5 absolute start-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input 
            type="text" 
            placeholder={t("products.searchByName")} 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full ps-10 pe-4 py-2 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition-all"
          />
        </div>
        
        <div className="flex w-full md:w-auto gap-4">
{/* company: the header switcher */}
          
          <select
            value={filterBrand}
            onChange={(e) => setFilterBrand(e.target.value)}
            disabled={!filterCompany || brands.length === 0}
            className="w-full md:w-48 px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-700 disabled:opacity-50"
          >
            <option value="">{t("products.allBrands")}</option>
            {brands.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="flex items-center justify-between gap-3 border-x border-gray-200 bg-teal-50 px-6 py-2 text-sm" data-testid="products-selection">
          <span className="text-teal-800">{selected.size}{" "}{t("products.selected")}</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setSelected(new Set())} className="px-3 py-1.5 text-gray-600 hover:text-gray-900">{t("products.clear")}</button>
            <button type="button" onClick={() => makeCertificates(products.filter((p) => selected.has(p.id)))} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 bg-white px-3 py-1.5 font-medium text-teal-700 hover:bg-teal-50" data-testid="make-certificates-selected">
              <FileCheck2 className="w-4 h-4" />{" "}{t("products.makeCertificates")}</button>
            <button type="button" onClick={() => setCopyFor(products.filter((p) => selected.has(p.id)))} className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 font-medium text-white hover:bg-teal-700">
              <Copy className="w-4 h-4" />{" "}{t("products.copyToBrand")}</button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-b-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm text-gray-600">
            <thead className="bg-gray-50 text-gray-700 font-semibold border-b border-gray-200 uppercase text-xs tracking-wider">
              <tr>
                <th className="ps-6 pe-0 py-4 w-8">
                  <input type="checkbox" aria-label={t("products.selectAll")} checked={products.length > 0 && products.every((p) => selected.has(p.id))} onChange={(e) => setSelected(e.target.checked ? new Set(products.map((p) => p.id)) : new Set())} />
                </th>
                <th className="px-6 py-4">{t("products.productInfo")}</th>
                <th className="px-6 py-4">{t("products.category")}</th>
                <th className="px-6 py-4">{t("products.companyBrand")}</th>
                <th className="px-6 py-4 text-center">{t("products.addedDate")}</th>
                <th className="px-6 py-4 text-end">{t("products.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td colSpan="6" className="px-6 py-12 text-center">
                    <div className="flex justify-center">
                      <span className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></span>
                    </div>
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center text-gray-400">
                      <Package className="w-16 h-16 mb-4 opacity-50" />
                      <p className="text-lg font-medium text-gray-900">{t("products.noProductsFound")}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product.id} onClick={() => openViewModal(product)} className="hover:bg-gray-50/50 transition-colors cursor-pointer group">
                    <td className="ps-6 pe-0 py-4" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={t("products.select", { name: product.name })} checked={selected.has(product.id)} onChange={() => toggleSelected(product.id)} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-gray-900 group-hover:text-teal-600 transition-colors" dir="auto">
                        <Link to={`/products/${product.id}`} className="hover:underline" data-testid="product-open">{product.name}</Link>
                        {/* one product, several packs (UI plan): the pack beside the name, never a "copy" */}
                        {product.packaging && <span className="ms-2 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold text-gray-700 align-middle">{product.packaging}</span>}
                        {product.sourceProductId && !product.packaging && (
                          <span className="ms-2 inline-flex items-center gap-1 rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-700 align-middle" title={t("products.copiedFromAnotherProduct")}>
                            <Link2 className="w-3 h-3" />{t("products.copy")}</span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500 font-mono mt-1 flex items-center gap-1">
                        <Package className="w-3 h-3" />
                        {product.gtin || t("products.noGtin")}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
                        {product.category?.name || "-"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900">{product.company?.name || "-"}</div>
                      {product.brand && (
                        <div className="text-xs text-gray-500 mt-1">{product.brand.name}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center text-sm text-gray-500">
                      {fmtDate(product.createdAt)}
                    </td>
                    <td className="px-6 py-4 text-end" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(product);
                          }}
                          className="p-2 text-gray-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors"
                          title={t("products.edit")}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCopyFor([product]);
                          }}
                          className="p-2 text-gray-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors"
                          title={t("products.copyToAnotherBrand")}
                          aria-label={t("products.copyToAnotherBrand2", { name: product.name })}
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(product.id);
                          }}
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title={t("products.delete")}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Overlay */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                <Package className="w-5 h-5 text-teal-600" />
                {modalMode === "add" ? t("products.addNewProduct") : modalMode === "edit" ? t("products.editProduct") : t("products.viewProductDetails")}
              </h2>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleSave} className="flex flex-col overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-4">
                {modalMode === "view" && currentProduct ? (
                  <div className="bg-gray-50 p-6 rounded-lg border border-gray-100 space-y-6">
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.productName")}</label>
                      <div className="text-gray-900 font-bold text-xl">{currentProduct.name}</div>
                      {/* the other names the search finds it by, Arabic ones too (retest 1 Dec) */}
                      {(currentProduct.companyId || currentProduct.company?.id) && (
                        <div className="mt-3">
                          <ProductNames companyId={currentProduct.companyId || currentProduct.company?.id} productId={currentProduct.id} canEdit={hasPermission(user, "update_products")} />
                        </div>
                      )}
                      {currentProduct.copyInfo?.source && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs" data-testid="copied-from">
                          <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-1 font-medium text-teal-800 border border-teal-100">
                            <Link2 className="w-3 h-3" />{" "}{t("products.copiedFrom", { name: currentProduct.copyInfo.source.name })}{currentProduct.copyInfo.source.brand?.name ? ` · ${currentProduct.copyInfo.source.brand.name}` : ""}
                            {currentProduct.copyInfo.source.company?.name ? ` (${currentProduct.copyInfo.source.company.name})` : ""}
                          </span>
                          <button type="button" onClick={() => setDiffFor(currentProduct.id)} className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 font-medium text-gray-700 hover:bg-gray-50">
                            <RefreshCw className="w-3 h-3" />{" "}{t("products.updateFromSource")}</button>
                        </div>
                      )}
                      {currentProduct.copyInfo?.sourceInOtherCompany && <div className="mt-2 text-xs text-gray-500">{t("products.copiedFromAProductIn")}</div>}
                      {currentProduct.copyInfo?.needsRegistrationNumber && (
                        <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 border border-amber-200" data-testid="needs-registration">
                          <AlertTriangle className="w-3 h-3" />{" "}{t("products.needsItsOwnRegistrationNumber")}</div>
                      )}
                      {currentProduct.copyInfo?.copies?.length > 0 && (
                        <div className="mt-2 text-xs text-gray-600" data-testid="used-by">{t("products.usedBy")}{currentProduct.copyInfo.copies.map((c, i) => (
                            <span key={c.id}>
                              {i ? ", " : ""}
                              <button type="button" className="text-teal-700 hover:underline" onClick={() => openViewModal(c)}>
                                {c.name}
                              </button>
                              {c.brand?.name ? ` (${c.brand.name})` : ""}
                            </span>
                          ))}
                        </div>
                      )}
                      {currentProduct.description && (
                        <p className="text-gray-600 text-sm mt-2 leading-relaxed">{currentProduct.description}</p>
                      )}
                    </div>
                    
                    <div className="grid grid-cols-2 gap-6 pt-4 border-t border-gray-200">
                      <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.gtinBarcodeCode")}<ProductFieldSource product={currentProduct} field="productCode" /></label>
                        <div className="text-gray-900 font-mono text-sm bg-white border border-gray-200 px-3 py-2 rounded-md inline-block">
                          {currentProduct.gtin || currentProduct.productCode || "—"}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.category")}</label>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium bg-teal-50 text-teal-700 border border-teal-100">
                          {currentProduct.category?.name || categories.find(c => c.id === currentProduct.categoryId)?.name || "—"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-6 pt-4 border-t border-gray-200">
                      <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.company")}</label>
                        <div className="text-gray-900 font-medium text-base">
                          {currentProduct.company?.name || companies.find(c => c.id === currentProduct.companyId)?.name || "—"}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.brand")}</label>
                        <div className="text-gray-900 font-medium text-base">
                          {currentProduct.brand?.name || modalBrands.find(b => b.id === currentProduct.brandId)?.name || "—"}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-6 pt-4 border-t border-gray-200">
                      <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.physicalForm")}<ProductFieldSource product={currentProduct} field="physicalForm" /></label>
                        <div className="text-gray-900 text-sm">{currentProduct.physicalForm || "—"}</div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.packaging")}<ProductFieldSource product={currentProduct} field="packaging" /></label>
                        <div className="text-gray-900 text-sm">{currentProduct.packaging || "—"}</div>
                      </div>
                    </div>

                    {currentProduct.appearance && (
                      <div className="pt-4 border-t border-gray-200">
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.appearance")}<ProductFieldSource product={currentProduct} field="appearance" /></label>
                        <div className="text-gray-900 text-sm">{currentProduct.appearance}</div>
                      </div>
                    )}

                    {currentProduct.targetSpecies && currentProduct.targetSpecies.length > 0 && (
                      <div className="pt-4 border-t border-gray-200">
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">{t("products.targetSpecies")}<ProductFieldSource product={currentProduct} field="targetSpecies" /></label>
                        <div className="flex flex-wrap gap-2">
                          {currentProduct.targetSpecies.map((species, i) => (
                            <span key={i} className="bg-white border border-gray-200 px-2.5 py-1 rounded-md text-sm text-gray-700">
                              {species}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {(currentProduct.indications || currentProduct.dosage) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-200">
                        {currentProduct.indications && (
                          <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.indications")}<ProductFieldSource product={currentProduct} field="indications" /></label>
                            <p className="text-gray-800 text-sm">{currentProduct.indications}</p>
                          </div>
                        )}
                        {currentProduct.dosage && (
                          <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.dosage")}<ProductFieldSource product={currentProduct} field="dosage" /></label>
                            <p className="text-gray-800 text-sm">{currentProduct.dosage}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {(currentProduct.withdrawalPeriod || currentProduct.storage) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-200">
                        {currentProduct.withdrawalPeriod && (
                          <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.withdrawalPeriod")}<ProductFieldSource product={currentProduct} field="withdrawalPeriod" /></label>
                            <p className="text-gray-800 text-sm">{currentProduct.withdrawalPeriod}</p>
                          </div>
                        )}
                        {currentProduct.storage && (
                          <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{t("products.storage")}<ProductFieldSource product={currentProduct} field="storage" /></label>
                            <p className="text-gray-800 text-sm">{currentProduct.storage}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {currentProduct.activeIngredients && (
                      <div className="pt-4 border-t border-gray-200">
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">{t("products.activeIngredients")}<ProductFieldSource product={currentProduct} field="activeIngredients" /></label>
                        <pre className="bg-white p-3 rounded-md border border-gray-200 text-sm overflow-x-auto text-gray-800 font-mono">
                          {JSON.stringify(currentProduct.activeIngredients, null, 2)}
                        </pre>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-6 pt-4 border-t border-gray-200 text-xs">
                      <div>
                        <span className="text-gray-500 font-semibold uppercase tracking-wider">{t("products.origin")}</span> 
                        <span className="ms-2 text-gray-900">{currentProduct.origin || "—"}</span>
                      </div>
                      <div>
                        <span className="text-gray-500 font-semibold uppercase tracking-wider">{t("products.reg")}</span> 
                        <span className="ms-2 text-gray-900">{currentProduct.registrationNumber || "—"}</span>
                      </div>
                    </div>

                  </div>
                ) : (
                  <>
                    {/* Mode Toggle for Add */}
                    {modalMode === "add" && (
                      <div className="flex justify-center mb-6">
                        <div className="bg-gray-100 p-1 rounded-lg inline-flex">
                          <button type="button" onClick={() => setExtractionMode("manual")} className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${extractionMode === "manual" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}>{t("products.manualSetup")}</button>
                          <AiAction><button type="button" onClick={() => setExtractionMode("ai")} className={`px-4 py-2 text-sm font-medium rounded-md transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${extractionMode === "ai" ? "bg-white text-blue-600 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}>
                            <Sparkles className="w-4 h-4" />{" "}{t("products.aiExtract")}</button></AiAction>
                        </div>
                      </div>
                    )}

                    {extractionMode === "manual" ? (
                      <>
                        {/* Stepper Header */}
                        <div className="flex items-center justify-between mb-6 px-2">
                          {[1, 2, 3, 4].map((step) => (
                            <div key={step} className="flex flex-col items-center flex-1">
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${currentStep === step ? 'bg-teal-600 text-white' : currentStep > step ? 'bg-teal-100 text-teal-600' : 'bg-gray-100 text-gray-400'}`}>
                                {step}
                              </div>
                            </div>
                          ))}
                        </div>

                        {currentStep === 1 && (
                          <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
                            <h3 className="text-lg font-bold text-gray-800 border-b pb-2">{t("products.step1BasicInformation")}</h3>
                            <div>
                              <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.productName2")}</label>
                              <input type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" required />
                            </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.gtinBarcode")}</label>
                          <input type="text" value={formData.gtin} onChange={(e) => setFormData({ ...formData, gtin: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.company2")}</label>
                          <select value={formData.companyId} onChange={(e) => setFormData({ ...formData, companyId: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none bg-white" required>
                            <option value="">{t("products.selectCompany")}</option>
                            {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">{t("products.brandOptional")}</label>
                          <select value={formData.brandId} onChange={(e) => setFormData({ ...formData, brandId: e.target.value })} disabled={!formData.companyId || modalBrands.length === 0} className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-gray-700 disabled:opacity-50">
                            <option value="">{t("products.noBrand")}</option>
                            {modalBrands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.category")}</label>
                          <select value={formData.categoryId} onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none bg-white">
                            <option value="">{t("products.noCategory")}</option>
                            {categoryOptions(categories).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                          </select>
                        </div>
                      </div>
                    )}

                    {currentStep === 2 && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
                        <h3 className="text-lg font-bold text-gray-800 border-b pb-2">{t("products.step2Characteristics")}</h3>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.physicalForm")}</label>
                            <input type="text" value={formData.physicalForm} onChange={(e) => setFormData({ ...formData, physicalForm: e.target.value })} placeholder={t("products.eGPowderLiquid")} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.appearance")}</label>
                            <input type="text" value={formData.appearance} onChange={(e) => setFormData({ ...formData, appearance: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.packaging")}</label>
                            <input type="text" value={formData.packaging} onChange={(e) => setFormData({ ...formData, packaging: e.target.value })} placeholder={t("products.eG25kgBag")} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.regNumber")}</label>
                            <input type="text" value={formData.registrationNumber} onChange={(e) => setFormData({ ...formData, registrationNumber: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.originCountry")}</label>
                            <input type="text" value={formData.origin} onChange={(e) => setFormData({ ...formData, origin: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.producer")}</label>
                            <input type="text" value={formData.producer} onChange={(e) => setFormData({ ...formData, producer: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.description")}</label>
                          <textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" rows="3"></textarea>
                        </div>
                      </div>
                    )}

                    {currentStep === 3 && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
                        <h3 className="text-lg font-bold text-gray-800 border-b pb-2">{t("products.step3MedicalUsage")}</h3>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.indications")}</label>
                          <textarea value={formData.indications} onChange={(e) => setFormData({ ...formData, indications: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" rows="2"></textarea>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.dosage")}</label>
                          <textarea value={formData.dosage} onChange={(e) => setFormData({ ...formData, dosage: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" rows="2"></textarea>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.mixingInstructions")}</label>
                          <textarea value={formData.mixingInstructions} onChange={(e) => setFormData({ ...formData, mixingInstructions: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" rows="2"></textarea>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.contraindications")}</label>
                          <textarea value={formData.contraindications} onChange={(e) => setFormData({ ...formData, contraindications: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" rows="2"></textarea>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.withdrawalPeriod")}</label>
                            <input type="text" value={formData.withdrawalPeriod} onChange={(e) => setFormData({ ...formData, withdrawalPeriod: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.storage")}</label>
                            <input type="text" value={formData.storage} onChange={(e) => setFormData({ ...formData, storage: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                          </div>
                        </div>
                      </div>
                    )}

                    {currentStep === 4 && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
                        <h3 className="text-lg font-bold text-gray-800 border-b pb-2">{t("products.step4CompositionSafety")}</h3>
                        
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.targetSpeciesCommaSeparated")}</label>
                          <input type="text" value={formData.targetSpecies.join(", ")} onChange={(e) => setFormData({ ...formData, targetSpecies: e.target.value.split(",").map(s => s.trim()) })} placeholder={t("products.eGPoultryCattleSheep")} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.userSafetyCommaSeparated")}</label>
                          <input type="text" value={formData.userSafety.join(", ")} onChange={(e) => setFormData({ ...formData, userSafety: e.target.value.split(",").map(s => s.trim()) })} placeholder={t("products.eGWearGlovesAvoid")} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none" />
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-2 flex justify-between items-center">
                            <span>{t("products.activeIngredients")}</span>
                            <button type="button" onClick={() => setFormData({ ...formData, activeIngredients: [...formData.activeIngredients, { name: "", concentration: "" }] })} className="text-teal-600 hover:text-teal-700 text-xs flex items-center gap-1 font-bold bg-teal-50 px-2 py-1 rounded">
                              <Plus className="w-3 h-3" />{" "}{t("products.addIngredient")}</button>
                          </label>
                          <div className="space-y-2">
                            {formData.activeIngredients.map((ing, i) => (
                              <div key={i} className="flex gap-2 items-center bg-gray-50 p-2 rounded-lg border border-gray-200">
                                <input type="text" placeholder={t("products.nameEGVitaminA")} value={ing.name} onChange={(e) => {
                                  const arr = [...formData.activeIngredients];
                                  arr[i].name = e.target.value;
                                  setFormData({ ...formData, activeIngredients: arr });
                                }} className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded-md outline-none focus:ring-2 focus:ring-teal-500" />
                                <input type="text" placeholder={t("products.concEG50")} value={ing.concentration} onChange={(e) => {
                                  const arr = [...formData.activeIngredients];
                                  arr[i].concentration = e.target.value;
                                  setFormData({ ...formData, activeIngredients: arr });
                                }} className="w-1/3 px-3 py-1.5 text-sm border border-gray-300 rounded-md outline-none focus:ring-2 focus:ring-teal-500" />
                                <button type="button" onClick={() => {
                                  const arr = formData.activeIngredients.filter((_, idx) => idx !== i);
                                  setFormData({ ...formData, activeIngredients: arr });
                                }} className="p-1.5 text-red-500 hover:bg-red-100 rounded-md transition-colors">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                            {formData.activeIngredients.length === 0 && (
                              <p className="text-xs text-gray-400 text-center py-2 bg-gray-50 rounded-lg border border-gray-200 border-dashed">{t("products.noActiveIngredientsAdded")}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                    {/* Certificate data (AI layers A4, backend plan.md §9): fixed inputs for what the active templates need */}
                    {modalMode === "edit" && currentProduct && certScope && (
                      <div className="pt-4 border-t border-gray-200">
                        <CertificateDataFields scope={certScope} productId={currentProduct.id} />
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-4 animate-in fade-in zoom-in-95">
                    <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl mb-4">
                      <h4 className="text-blue-800 font-bold flex items-center gap-2 mb-1"><Sparkles className="w-4 h-4" />{" "}{t("products.aiPoweredExtraction")}</h4>
                      <p className="text-blue-600 text-sm">{t("products.pasteAnyRawTextFrom")}</p>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.rawText")}</label>
                      <textarea 
                        value={formData.rawText} 
                        onChange={(e) => setFormData({ ...formData, rawText: e.target.value })} 
                        className="w-full px-3 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" 
                        rows="6" 
                        placeholder={t("products.pasteProductDetailsHere")} 
                        required 
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.company2")}</label>
                        <select value={formData.companyId} onChange={(e) => setFormData({ ...formData, companyId: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white" required>
                          <option value="">{t("products.selectCompany")}</option>
                          {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">{t("products.brandOptional")}</label>
                        <select value={formData.brandId} onChange={(e) => setFormData({ ...formData, brandId: e.target.value })} disabled={!formData.companyId || modalBrands.length === 0} className="w-full px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-gray-700 disabled:opacity-50">
                          <option value="">{t("products.noBrand")}</option>
                          {modalBrands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1">{t("products.categoryOptional")}</label>
                      <select value={formData.categoryId} onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white">
                        <option value="">{t("products.noCategory")}</option>
                        {categoryOptions(categories).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                      </select>
                    </div>
                  </div>
                )}
                </>
              )}
            </div>
              
            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-between items-center shrink-0 mt-6">
              {modalMode === "view" ? (
                <div className="flex gap-2">
                  <Button 
                    variant="secondary" 
                    onClick={() => openEditModal(currentProduct)} 
                    type="button"
                    className="text-teal-600 border-teal-200 hover:bg-teal-50 hover:border-teal-300"
                  >
                    <Edit2 className="w-4 h-4 me-2" />{t("products.editProduct")}</Button>
                  <Button variant="secondary" onClick={() => setCopyFor([currentProduct])} type="button" className="text-teal-600 border-teal-200 hover:bg-teal-50 hover:border-teal-300">
                    <Copy className="w-4 h-4 me-2" />{t("products.copyToAnotherBrand")}</Button>
                  <Button 
                    variant="secondary" 
                    onClick={() => {
                      handleDelete(currentProduct.id);
                      closeModal();
                    }} 
                    type="button"
                    className="text-red-600 border-red-200 hover:bg-red-50 hover:border-red-300"
                  >
                    <Trash2 className="w-4 h-4 me-2" />{t("products.delete")}</Button>
                </div>
              ) : (
                <div></div>
              )}
              
              <div className="flex gap-3">
                {modalMode === "view" ? (
                  <Button variant="secondary" onClick={closeModal} type="button">{t("products.close")}</Button>
                ) : (
                <>
                  <Button variant="secondary" onClick={closeModal} type="button" disabled={isExtractingAi || isSubmitting}>{t("products.cancel")}</Button>
                  
                  {extractionMode === "manual" ? (
                    <>
                      {currentStep > 1 && (
                        <Button variant="secondary" onClick={() => setCurrentStep(currentStep - 1)} type="button">{t("products.previous")}</Button>
                      )}
                      {currentStep < 4 ? (
                        // distinct keys: reusing one <button> node turned the click on "Next" (step 3) into a submit of the new type="submit" button
                        <Button key="next" type="button" onClick={() => setCurrentStep(currentStep + 1)} className="bg-teal-600 hover:bg-teal-700 text-white border-none">{t("products.next")}</Button>
                      ) : (
                        <Button key="save" type="submit" isLoading={isSubmitting} className="bg-teal-600 hover:bg-teal-700 text-white border-none">
                          {modalMode === "add" ? t("products.createProduct") : t("products.saveChanges")}
                        </Button>
                      )}
                    </>
                  ) : (
                    <Button type="submit" isLoading={isExtractingAi} className="bg-blue-600 hover:bg-blue-700 text-white border-none flex items-center gap-2">
                      {isExtractingAi ? t("products.extracting") : t("products.extractSave")}
                    </Button>
                  )}
                </>
              )}
              </div>
            </div>
          </form>
        </div>
      </div>
    )}
      {copyFor && <CopyToBrandModal products={copyFor} isSystem={isSystem} companies={companies} onClose={() => setCopyFor(null)} onDone={afterCopy} />}
      {diffFor && (
        <SourceDiffModal
          productId={diffFor}
          onClose={() => setDiffFor(null)}
          onDone={(out) => {
            setDiffFor(null);
            if (out?.product) openViewModal(out.product);
          }}
        />
      )}
    </div>
  );
}
