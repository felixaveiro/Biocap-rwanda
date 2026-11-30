import { apiRequest } from "./client";
import type { AuditLogPagination } from "./audit";

export interface IpBlockAdmin {
  _id?: string;
  username?: string;
  firstName?: string;
  lastName?: string;
}

export interface IpBlock {
  _id: string;
  ip: string;
  reason?: string;
  createdAt?: string;
  blockedBy?: IpBlockAdmin | string | null;
  createdBy?: IpBlockAdmin | string | null;
  addedBy?: IpBlockAdmin | string | null;
}

export interface IpBlockListResponse {
  data: IpBlock[];
  pagination: AuditLogPagination;
}

export interface CreateIpBlockPayload {
  ip: string;
  reason?: string;
}

const EMPTY_PAGINATION: AuditLogPagination = {
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPrevPage: false,
};

export async function listIpBlocks(page = 1, limit = 20): Promise<IpBlockListResponse> {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  const res = await apiRequest<
    Partial<IpBlockListResponse> & { blocks?: IpBlock[]; ipBlocks?: IpBlock[] }
  >(`/api/admin/ip-blocks?${query.toString()}`, { auth: true, cache: "no-store" });

  const rows = res?.data ?? res?.blocks ?? res?.ipBlocks;
  if (!Array.isArray(rows)) {
    throw new Error("The IP block service returned an unexpected response.");
  }
  return { data: rows, pagination: res.pagination ?? { ...EMPTY_PAGINATION, total: rows.length } };
}

export async function blockIp(payload: CreateIpBlockPayload): Promise<unknown> {
  return apiRequest<unknown>("/api/admin/ip-blocks", {
    method: "POST",
    auth: true,
    body: payload,
  });
}

export async function unblockIp(id: string): Promise<{ message?: string }> {
  return apiRequest<{ message?: string }>(
    `/api/admin/ip-blocks/${encodeURIComponent(id)}`,
    { method: "DELETE", auth: true }
  );
}