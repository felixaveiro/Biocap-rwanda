'use client';

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Fraunces, Inter, IBM_Plex_Mono } from "@/lib/fonts";
import { AlertCircle, ChevronLeft, ChevronRight, History, RefreshCw, ShieldBan, Trash2 } from "lucide-react";
import Header from "@/components/Header";
import { useSession } from "@/hooks/useSession";
import { ApiError } from "@/lib/api/client";
import type { AuditLogPagination } from "@/lib/api/audit";
import { type IpBlock, blockIp, listIpBlocks, unblockIp } from "@/lib/api/ipBlocks";

const fraunces = Fraunces({ subsets: ["latin"], weight: ["500", "600"], style: ["normal", "italic"], variable: "--font-display" });
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-body" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["500"], variable: "--font-mono" });

const LABEL_CLS = "block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8B9188]";
const INPUT_CLS =
  "mt-1.5 w-full border border-[#D9D4C6] bg-white px-3 py-2.5 text-sm font-medium text-[#1E2620] placeholder:text-[#B3AF9F] transition focus:border-[#3F6B4F] focus:outline-none focus:ring-4 focus:ring-[#3F6B4F]/10";
const TH_CLS = "px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8B9188]";
const PAGER_BTN_CLS =
  "inline-flex items-center gap-1 border border-[#D9D4C6] bg-white px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-[#3A4239] transition hover:bg-[#FAF9F5] disabled:cursor-not-allowed disabled:opacity-40";

const EMPTY_PAGINATION: AuditLogPagination = {
  page: 1, limit: 20, total: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false,
};

function getBlockedByName(block: IpBlock): string {
  const who = block.blockedBy ?? block.createdBy ?? block.addedBy;
  if (!who) return "Not recorded";
  if (typeof who === "string") return who;
  return [who.firstName, who.lastName].filter(Boolean).join(" ") || who.username || "Not recorded";
}

function formatTimestamp(value?: string): string {
  if (!value) return "Not recorded";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

export default function AdminIpBlocksPage() {
  const { user, loading: sessionLoading, allowed } = useSession("admin:audit:read");
  const [blocks, setBlocks] = useState<IpBlock[]>([]);
  const [pagination, setPagination] = useState(EMPTY_PAGINATION);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ip, setIp] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const isAdmin = !sessionLoading && allowed && user?.role === "admin";

  const fetchBlocks = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await listIpBlocks(page, 20);
      setBlocks(res.data);
      setPagination(res.pagination);
    } catch (error: unknown) {
      setBlocks([]);
      setPagination(EMPTY_PAGINATION);
      setErrorMessage(
        error instanceof ApiError && error.status === 403
          ? "You do not have permission to manage blocked IP addresses."
          : error instanceof Error
          ? error.message
          : "Failed to load blocked IP addresses."
      );
    } finally {
      setIsLoading(false);
    }
  }, [page]);

  useEffect(() => {
    if (isAdmin) void fetchBlocks();
  }, [isAdmin, fetchBlocks, reloadKey]);

  async function handleBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setErrorMessage(null);
    if (!ip.trim()) {
      setErrorMessage("Enter an IPv4 or IPv6 address.");
      return;
    }
    setSubmitting(true);
    try {
      await blockIp({ ip: ip.trim(), reason: reason.trim() || undefined });
      setNotice(`${ip.trim()} is now blocked.`);
      setIp("");
      setReason("");
      if (page === 1) setReloadKey((k) => k + 1);
      else setPage(1);
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to block IP address.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnblock(block: IpBlock) {
    if (!window.confirm(`Unblock ${block.ip}? This address will regain API access.`)) return;
    setNotice(null);
    setErrorMessage(null);
    setRemovingId(block._id);
    try {
      await unblockIp(block._id);
      setNotice(`${block.ip} has been unblocked.`);
      if (blocks.length === 1 && page > 1) setPage(page - 1);
      else setReloadKey((k) => k + 1);
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to unblock IP address.");
    } finally {
      setRemovingId(null);
    }
  }

  const fontVars = `${fraunces.variable} ${inter.variable} ${plexMono.variable}`;
  const displayFont: React.CSSProperties = { fontFamily: "var(--font-display)" };
  const monoFont: React.CSSProperties = { fontFamily: "var(--font-mono)" };

  if (sessionLoading) {
    return (
      <div className={`${fontVars} min-h-screen bg-[#FAF9F5]`} style={{ fontFamily: "var(--font-body)" }}>
        <Header title="Blocked IPs" subtitle="Authenticating session credentials…" />
      </div>
    );
  }
  if (!allowed || user?.role !== "admin") return null;

  return (
    <div className={`${fontVars} min-h-screen bg-[#FAF9F5] pb-16`} style={{ fontFamily: "var(--font-body)" }}>
      <Header title="Blocked IPs" subtitle="Admin-only control of IP addresses denied API access" />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 grid grid-cols-1 border border-[#E2DDCF] bg-white sm:grid-cols-2">
          <div className="border-b border-[#E2DDCF] p-5 sm:border-b-0 sm:border-r">
            <div className="flex items-center gap-1.5 text-[#B65C4B]">
              <ShieldBan size={13} />
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8B9188]" style={monoFont}>Blocked addresses</p>
            </div>
            <p className="mt-2 text-4xl italic leading-none text-[#B65C4B]" style={displayFont}>{pagination.total}</p>
          </div>
          <div className="flex items-center p-5">
            <Link
              href="/admin/history-logs"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#3F6B4F] hover:text-[#2C4B38]"
            >
              <History size={14} />
              See block / unblock events in History Logs (target type: IpBlock)
            </Link>
          </div>
        </div>

        {(errorMessage || notice) && (
          <div
            role={errorMessage ? "alert" : "status"}
            className={`mb-6 flex items-center justify-between gap-4 border p-4 ${
              errorMessage
                ? "border-[#B65C4B]/40 bg-[#B65C4B]/10 text-[#8B4136]"
                : "border-[#3F6B4F]/40 bg-[#3F6B4F]/10 text-[#2C4B38]"
            }`}
          >
            <div className="flex items-center gap-3">
              <AlertCircle size={18} />
              <p className="text-sm font-medium">{errorMessage ?? notice}</p>
            </div>
            {errorMessage && (
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="inline-flex shrink-0 items-center gap-1.5 border border-[#B65C4B]/40 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#8B4136] transition hover:bg-[#B65C4B] hover:text-white"
              >
                <RefreshCw size={13} />
                Retry Sync
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleBlock} className="mb-6 grid gap-4 border border-[#E2DDCF] bg-white p-5 sm:grid-cols-2 lg:grid-cols-[1fr_2fr_auto]">
          <label className={LABEL_CLS} style={monoFont}>
            IP address
            <input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.0.2.10" className={INPUT_CLS} style={{ fontFamily: "var(--font-body)" }} disabled={submitting} />
          </label>
          <label className={LABEL_CLS} style={monoFont}>
            Reason
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Repeated automated requests" className={INPUT_CLS} style={{ fontFamily: "var(--font-body)" }} disabled={submitting} />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 border border-[#B65C4B]/40 bg-[#B65C4B] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-white transition hover:bg-[#8B4136] disabled:opacity-60"
            >
              <ShieldBan size={14} />
              {submitting ? "Blocking…" : "Block IP"}
            </button>
          </div>
        </form>

        <section className="overflow-hidden border border-[#E2DDCF] bg-white">
          <div className="border-b border-[#E2DDCF] px-5 py-4">
            <h2 className="text-xl font-medium text-[#1E2620]" style={displayFont}>Blocked IP addresses</h2>
            <p className="mt-1 text-xs text-[#8B9188]">Exact-match blocks stay in force until an administrator removes them.</p>
          </div>

          {isLoading ? (
            <div className="animate-pulse space-y-3 p-5" aria-label="Loading blocked IPs">
              <div className="h-10 bg-[#EDEAE0]" />
              <div className="h-16 bg-[#EDEAE0]" />
            </div>
          ) : blocks.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#8B9188]">No IP addresses are blocked.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm text-[#3A4239]">
                <thead className="border-b border-[#E2DDCF] bg-[#FAF9F5]" style={monoFont}>
                  <tr>
                    <th scope="col" className={TH_CLS}>IP address</th>
                    <th scope="col" className={TH_CLS}>Reason</th>
                    <th scope="col" className={TH_CLS}>Blocked by</th>
                    <th scope="col" className={TH_CLS}>Blocked on</th>
                    <th scope="col" className={TH_CLS}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DDCF]">
                  {blocks.map((block) => (
                    <tr key={block._id} className="align-top transition hover:bg-[#FAF9F5]">
                      <td className="px-5 py-4 font-medium text-[#1E2620]" style={monoFont}>{block.ip}</td>
                      <td className="px-5 py-4">{block.reason || <span className="text-[#B3AF9F]">—</span>}</td>
                      <td className="px-5 py-4">{getBlockedByName(block)}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-[#8B9188]">{formatTimestamp(block.createdAt)}</td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleUnblock(block)}
                          disabled={removingId === block._id}
                          className="inline-flex items-center gap-1.5 border border-[#D9D4C6] bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#3A4239] transition hover:bg-[#FAF9F5] disabled:opacity-50"
                        >
                          <Trash2 size={13} />
                          {removingId === block._id ? "Removing…" : "Unblock"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[#E2DDCF] px-5 py-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8B9188]" style={monoFont}>
              Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={!pagination.hasPrevPage || isLoading} className={PAGER_BTN_CLS}>
                <ChevronLeft size={14} /> Previous
              </button>
              <button type="button" onClick={() => setPage((p) => p + 1)} disabled={!pagination.hasNextPage || isLoading} className={PAGER_BTN_CLS}>
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}