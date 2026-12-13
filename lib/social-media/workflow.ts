import type { ContentApprovalStatus, ContentWorkflowStatus } from "@prisma/client";

export class WorkflowError extends Error {
  constructor(public code: string, message: string, public status = 409) {
    super(message);
  }
}

export type WorkflowAction =
  | "submit_review"
  | "approve"
  | "reject"
  | "request_changes"
  | "move_ready"
  | "schedule"
  | "unschedule"
  | "mark_external_scheduled"
  | "mark_published"
  | "reopen";

export const WORKFLOW_ACTION_LABELS: Record<WorkflowAction, string> = {
  submit_review: "Kirim untuk review",
  approve: "Setujui",
  reject: "Tolak",
  request_changes: "Minta revisi",
  move_ready: "Tandai Ready",
  schedule: "Jadwalkan",
  unschedule: "Batalkan jadwal",
  mark_external_scheduled: "Tandai Scheduled Externally",
  mark_published: "Tandai Published",
  reopen: "Buka kembali",
};

type State = {
  status: ContentWorkflowStatus;
  approvalStatus: ContentApprovalStatus;
  plannedAt: Date | null;
  publishedUrl?: string | null;
};

export function canEditContent(input: State): boolean {
  return input.status !== "PUBLISHED";
}

export function canPublishContent(input: State): boolean {
  return input.approvalStatus === "APPROVED";
}

export function assertPublishable(input: State): void {
  if (!canPublishContent(input)) {
    throw new WorkflowError(
      "NOT_APPROVED",
      "Konten belum disetujui. Publikasi tidak diizinkan sebelum approval.",
    );
  }
}

export function allowedActions(input: State): WorkflowAction[] {
  const actions: WorkflowAction[] = [];
  const { status, approvalStatus } = input;
  if (status === "REVIEW" && approvalStatus === "PENDING") {
    actions.push("approve", "reject", "request_changes");
  }
  if (["IDEA", "SCRIPT", "DESIGN", "NEEDS_REVISION", "REJECTED"].includes(status)) {
    actions.push("submit_review");
  }
  if (status === "READY" && approvalStatus === "APPROVED") {
    actions.push("schedule");
    if (input.plannedAt) actions.push("mark_external_scheduled");
  }
  if (status === "SCHEDULED") {
    actions.push("unschedule");
    if (approvalStatus === "APPROVED") actions.push("mark_external_scheduled", "mark_published");
  }
  if (status === "PUBLISHED") actions.push("reopen");
  return actions;
}

export function applyTransition(
  input: State,
  action: WorkflowAction,
  context: { now?: Date; publishedUrl?: string | null } = {},
): Pick<State, "status" | "approvalStatus"> {
  const now = context.now ?? new Date();
  const { status, approvalStatus } = input;

  switch (action) {
    case "submit_review":
      if (!["IDEA", "SCRIPT", "DESIGN", "NEEDS_REVISION", "REJECTED"].includes(status)) {
        throw new WorkflowError("INVALID_TRANSITION", "Konten pada tahap ini tidak dapat dikirim untuk review.");
      }
      return { status: "REVIEW", approvalStatus: "PENDING" };

    case "approve":
      if (status !== "REVIEW" || approvalStatus !== "PENDING") {
        throw new WorkflowError("INVALID_TRANSITION", "Hanya konten yang menunggu review dapat disetujui.");
      }
      return { status: "READY", approvalStatus: "APPROVED" };

    case "reject":
      if (status !== "REVIEW" || approvalStatus !== "PENDING") {
        throw new WorkflowError("INVALID_TRANSITION", "Hanya konten yang menunggu review dapat ditolak.");
      }
      return { status: "REJECTED", approvalStatus: "REJECTED" };

    case "request_changes":
      if (status !== "REVIEW" || approvalStatus !== "PENDING") {
        throw new WorkflowError("INVALID_TRANSITION", "Permintaan revisi hanya berlaku pada konten yang menunggu review.");
      }
      return { status: "NEEDS_REVISION", approvalStatus: "NEEDS_REVISION" };

    case "move_ready":
      if (approvalStatus !== "APPROVED") {
        throw new WorkflowError("NOT_APPROVED", "Konten harus disetujui sebelum masuk tahap Ready.");
      }
      return { status: "READY", approvalStatus };

    case "schedule": {
      if (approvalStatus !== "APPROVED") {
        throw new WorkflowError("NOT_APPROVED", "Konten harus disetujui sebelum dijadwalkan.");
      }
      if (!input.plannedAt) {
        throw new WorkflowError("PLANNED_AT_REQUIRED", "Isi tanggal dan waktu publikasi sebelum menjadwalkan.");
      }
      if (input.plannedAt.getTime() < now.getTime() - 60_000) {
        throw new WorkflowError("DATE_IN_PAST", "Tanggal publikasi sudah lewat. Perbarui jadwal terlebih dahulu.");
      }
      return { status: "SCHEDULED", approvalStatus };
    }

    case "unschedule":
      if (!["SCHEDULED", "READY"].includes(status)) {
        throw new WorkflowError("INVALID_TRANSITION", "Konten ini tidak sedang terjadwal.");
      }
      return { status: "READY", approvalStatus };

    case "mark_external_scheduled":
      if (approvalStatus !== "APPROVED") {
        throw new WorkflowError("NOT_APPROVED", "Konten harus disetujui sebelum ditandai terjadwal.");
      }
      if (!input.plannedAt) {
        throw new WorkflowError("PLANNED_AT_REQUIRED", "Isi tanggal dan waktu publikasi terlebih dahulu.");
      }
      return { status: "SCHEDULED", approvalStatus };

    case "mark_published":
      assertPublishable(input);
      if (!context.publishedUrl?.trim()) {
        throw new WorkflowError("URL_REQUIRED", "Isi tautan hasil publikasi sebelum menandai Published.");
      }
      return { status: "PUBLISHED", approvalStatus };

    case "reopen":
      if (status !== "PUBLISHED") {
        throw new WorkflowError("INVALID_TRANSITION", "Hanya konten Published yang dapat dibuka kembali.");
      }
      return { status: "SCHEDULED", approvalStatus };

    default:
      throw new WorkflowError("INVALID_TRANSITION", "Aksi workflow tidak dikenal.");
  }
}

const MATERIAL_FIELDS = [
  "title",
  "caption",
  "hashtags",
  "callToAction",
  "brief",
  "format",
  "platform",
  "plannedAt",
  "slides",
  "assets",
] as const;

/**
 * Editing an approved item invalidates the approval. This keeps the rule
 * "never publish something that has not been approved in its current form".
 */
export function approvalIsInvalidated(
  current: State,
  patch: Record<string, unknown>,
): boolean {
  if (current.approvalStatus !== "APPROVED") return false;
  return MATERIAL_FIELDS.some((field) => {
    if (!(field in patch)) return false;
    const next = patch[field];
    if (field === "plannedAt") {
      const currentMs = current.plannedAt?.getTime() ?? null;
      const nextMs = next instanceof Date ? next.getTime() : next ? new Date(String(next)).getTime() : null;
      return currentMs !== nextMs;
    }
    if (field === "slides" || field === "assets") return Array.isArray(next) && next.length > 0;
    return true;
  });
}
