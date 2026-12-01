// A product as a picker shows it: "name · pack" — two packs of one name are two products (QA 1 Dec: the chat
// showed «H-RESPI» twice). The pack is left out only when the name already carries it ("OLIGOVET 100mL").
const squash = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");
export function productLabel(p) {
  if (!p) return "";
  const pack = p.pack || p.packaging || p.volume || null;
  const name = String(p.name || "");
  return pack && !squash(name).includes(squash(pack)) ? `${name} · ${pack}` : name;
}
