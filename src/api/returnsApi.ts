import { apiClient } from "./apiClient";

export type ReturnStatus = "REQUESTED" | "RECEIVED" | "INSPECTED" | "APPROVED" | "REJECTED" | "CLOSED";
export type ReturnType = "RETURN" | "EXCHANGE";
export type InspectionResult = "PASSED" | "FAILED";

export type ReturnRequest = {
  id: string;
  orderId: string;
  type: ReturnType;
  status: ReturnStatus;
  reason: string;
  note: string | null;
  source: string;
  createdAt: string;
  /** Phase 4C: the goods came back */
  receivedAt?: string | null;
  receivedNote?: string | null;
  /** Phase 4C: what the inspection found */
  inspectedAt?: string | null;
  inspectionResult?: InspectionResult | null;
  inspectionNote?: string | null;
  /** Approval / rejection */
  decidedAt: string | null;
  decisionNote?: string | null;
  order?: {
    id: string;
    orderNumber: string;
    customerName: string | null;
    shippingPhone: string | null;
    totalAmount: string | number;
    status: string;
  };
};

/**
 * Phase 4C workflow (the backend enforces it): the goods must come back and be inspected before
 * anyone approves. An approved RETURN is what allows refunding a shipped / delivered card order.
 */
export type ReturnAction = "receive" | "inspect" | "approve" | "reject" | "close";

/** What can be done next with this return, in the backend's order. */
export const returnActionsFor = (
  row: Pick<ReturnRequest, "status" | "inspectionResult" | "receivedAt">,
): ReturnAction[] => {
  switch (row.status) {
    case "REQUESTED":
      return ["receive", "reject"];
    case "RECEIVED":
      return ["inspect", "reject"];
    case "INSPECTED":
      return row.inspectionResult === "PASSED" ? ["approve", "reject"] : ["reject"];
    case "APPROVED":
      // An approval made before Phase 4C (before receipt) must go through receipt and inspection.
      return row.receivedAt ? ["close"] : ["receive", "close"];
    default:
      return [];
  }
};

/** The permission each action needs (same as the backend routes). */
export const RETURN_ACTION_PERMISSION: Record<ReturnAction, string> = {
  receive: "orders.update_status",
  inspect: "orders.update_status",
  close: "orders.update_status",
  approve: "returns.approve",
  reject: "returns.approve",
};

/** Actions whose note is mandatory, and its length (backend: 5-1000). */
export const RETURN_NOTE_REQUIRED: ReadonlySet<ReturnAction> = new Set(["inspect", "approve", "reject"]);
export const RETURN_NOTE_MIN = 5;
export const RETURN_NOTE_MAX = 1000;

/** True when this return allows refunding the order (received, inspected PASSED, approved). */
export const returnAuthorizesRefund = (row: ReturnRequest): boolean =>
  row.type === "RETURN" &&
  row.status === "APPROVED" &&
  Boolean(row.receivedAt) &&
  Boolean(row.inspectedAt) &&
  row.inspectionResult === "PASSED" &&
  Boolean(row.decidedAt);

export const getReturns = async (
  params: { status?: ReturnStatus; page?: number; limit?: number } = {},
): Promise<{ data: ReturnRequest[]; total: number }> => {
  const res = await apiClient.get("/api/v1/admin/returns", { params });
  const body = res.data ?? {};
  return { data: Array.isArray(body.data) ? body.data : [], total: Number(body.meta?.total ?? 0) };
};

export const createReturn = async (input: {
  order: string;
  type: ReturnType;
  reason: string;
  note?: string;
}): Promise<ReturnRequest> => (await apiClient.post("/api/v1/admin/returns", input)).data;

/** One step of the workflow. The server answers with the return as it now is. */
export const runReturnAction = async (
  id: string,
  action: ReturnAction,
  input: { note?: string; result?: InspectionResult } = {},
): Promise<ReturnRequest> => {
  const path = `/api/v1/admin/returns/${encodeURIComponent(id)}`;
  const note = input.note?.trim() || undefined;
  switch (action) {
    case "receive":
      return (await apiClient.post(`${path}/receive`, note ? { note } : {})).data;
    case "inspect":
      return (await apiClient.post(`${path}/inspect`, { result: input.result, note })).data;
    case "approve":
      return (await apiClient.post(`${path}/approve`, { note })).data;
    case "reject":
      return (await apiClient.post(`${path}/reject`, { note })).data;
    case "close":
      return (await apiClient.patch(path, { status: "CLOSED", ...(note ? { note } : {}) })).data;
  }
};

export type CodSummary = {
  inTransit: { orders: number; amount: number };
  deliveredLast30Days: { orders: number; amount: number };
};

export const getCodSummary = async (): Promise<CodSummary> =>
  (await apiClient.get("/api/v1/admin/dashboard/cod-summary")).data;
