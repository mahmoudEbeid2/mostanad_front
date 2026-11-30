// New request page (30 Nov): the request's lines and settings — shared by its tabs and its right column.

export const CODES = ["COA", "COC", "HC", "FSC"];

/** one key per line: the product (or the asked name + pack) and its batch */
export const lineKey = (l) => (l.productId ? `p:${l.productId}` : `n:${String(l.asked || l.name || "").toLowerCase()}|${l.pack || ""}`) + (l.lotNo ? `|${l.lotNo}` : "");

/** certificates the request makes: a per-invoice type is one for all lines, the others one per line */
export function certificateCount(lines, codes, perAll) {
  return codes.reduce((n, c) => n + (perAll[c] ? (lines > 0 ? 1 : 0) : lines), 0);
}

/** an invoice's lines → request lines (matched ones with their product; the others with the candidates) */
export function invoiceLines(inv) {
  return (inv.items || [])
    .slice()
    .sort((a, b) => (a.lineNo || 0) - (b.lineNo || 0))
    .map((i) => {
      const matched = i.matchStatus === "matched" && i.productId;
      return {
        productId: matched ? i.productId : null,
        name: matched ? i.product?.name || i.data?.name : i.data?.name || "",
        asked: i.data?.name || "",
        pack: i.data?.packing || (matched ? i.product?.packaging : null) || null,
        lotNo: i.data?.batchNo || "",
        quantity: i.data?.quantity || null,
        status: matched ? "matched" : "unmatched",
        candidates: matched ? [] : (i.matchCandidates || []).map((c) => ({ id: c.productId, name: c.name, packaging: c.packaging || null })).filter((c) => c.id),
        source: "invoice",
      };
    });
}
