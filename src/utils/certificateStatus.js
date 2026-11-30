/** A certificate's one status (28 Nov prod test): its review step while a draft, «approved» once final */
export const certificateStatus = (c) => (!c ? null : c.status === "final" ? "approved" : c.status === "draft" ? c.reviewStatus || "draft" : c.status);
