'use client';

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { Fraunces, Inter, IBM_Plex_Mono } from "@/lib/fonts";
import Header from "@/components/Header";
import UserTable from "@/components/UserTable";
import { usersApi } from "@/lib/api/users";
import { useSession } from "@/hooks/useSession";
import { User, Role, ROLES, ROLE_LABELS, PaginatedResponse } from "@/types";
import {
  UserPlus,
  Users as UsersIcon,
  Search,
  Filter,
  ShieldCheck,
  UserCheck,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

// ── Same editorial system as Header / Overview / BlogTable / Trash:
// canvas #FAF9F5 · ink #1E2620 · moss #3F6B4F · gold #A9812F · clay #B65C4B · line #E2DDCF
const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-display",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-body",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-mono",
});

const FETCH_PAGE_SIZE = 100; // batch size when loading from the API
const TEAM_PAGE_SIZE = 10; // rows shown per page in the table

type ListResponse = PaginatedResponse<User> & {
  users?: User[];
  totalPages?: number;
  pagination?: { totalPages?: number; pages?: number };
};

const extractUsers = (response: ListResponse | User[]): User[] => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.users)) return response.users;
  if (Array.isArray(response?.docs)) return response.docs;
  return [];
};

// Only confirmed accounts belong in User Management.
// Pending / rejected registrations are handled in the Pending Accounts page.
const isConfirmedAccount = (member: User) => {
  const status = (member as unknown as { profileReviewStatus?: string }).profileReviewStatus;
  return status !== "pending" && status !== "needs_attention";
};

export default function AdminTeamPage() {
  const {
    user: currentAdminUser,
    loading: sessionLoading,
    allowed: isPermissionAllowed,
  } = useSession("user:view");

  const [teamMembersList, setTeamMembersList] = useState<User[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [fetchErrorMessage, setFetchErrorMessage] = useState<string | null>(null);

  // Search, Filter & Pagination States
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>("ALL");
  const [currentPage, setCurrentPage] = useState(1);

  const fetchTeamMembers = useCallback(async () => {
    if (!currentAdminUser || !isPermissionAllowed) return;

    setIsDataLoading(true);
    setFetchErrorMessage(null);

    try {
      const adminRole = currentAdminUser.role as Role;
      const collected: User[] = [];
      const seenIds = new Set<string>();
      let page = 1;
      let totalPages = 1;

      // Load every page from the backend, then paginate in the UI.
      while (page <= totalPages) {
        const apiResponse: ListResponse | User[] = await usersApi.listUsers(adminRole, {
          page,
          limit: FETCH_PAGE_SIZE,
        });
        const batch = extractUsers(apiResponse);

        let added = 0;
        for (const member of batch) {
          if (seenIds.has(member._id)) continue;
          seenIds.add(member._id);
          collected.push(member);
          added += 1;
        }

        const reportedTotalPages = Array.isArray(apiResponse)
          ? undefined
          : apiResponse.pagination?.totalPages ??
            apiResponse.pagination?.pages ??
            apiResponse.totalPages;

        if (typeof reportedTotalPages === "number") {
          totalPages = Math.max(page, reportedTotalPages);
        } else if (batch.length === FETCH_PAGE_SIZE && added > 0) {
          totalPages = page + 1;
        } else {
          totalPages = page;
        }

        if (added === 0) break;
        page += 1;
      }

      setTeamMembersList(collected.filter(isConfirmedAccount));
    } catch (error: unknown) {
      console.error("Failed to fetch team members:", error);
      const detailedMessage =
        error instanceof Error ? error.message : "Failed to load team directory from server.";
      setFetchErrorMessage(detailedMessage);
    } finally {
      setIsDataLoading(false);
    }
  }, [currentAdminUser, isPermissionAllowed]);

  useEffect(() => {
    if (currentAdminUser && isPermissionAllowed) {
      fetchTeamMembers();
    }
  }, [currentAdminUser, isPermissionAllowed, fetchTeamMembers]);

  // Go back to page 1 whenever the search or role filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedRoleFilter]);

  // Compute key summary metrics (confirmed accounts only)
  const directoryMetrics = useMemo(() => {
    const totalCount = teamMembersList.length;

    const activeCount = teamMembersList.filter((member) => {
      const extraDetails = member as unknown as { isActive?: boolean; isApproved?: boolean };
      return extraDetails.isActive !== false && extraDetails.isApproved !== false;
    }).length;

    const adminsAndOfficersCount = teamMembersList.filter(
      (member) => member.role === "admin" || member.role === "communication_officer"
    ).length;

    return { totalCount, activeCount, adminsAndOfficersCount };
  }, [teamMembersList]);

  // Filter team members by search string and selected role
  const filteredTeamMembers = useMemo(() => {
    const query = searchQuery.toLowerCase();
    return teamMembersList.filter((member) => {
      const fullName = `${member.firstName || ""} ${member.lastName || ""}`.toLowerCase();
      const matchesSearch =
        fullName.includes(query) ||
        member.email?.toLowerCase().includes(query) ||
        member.username?.toLowerCase().includes(query);

      const matchesRole =
        selectedRoleFilter === "ALL" || member.role === selectedRoleFilter;

      return matchesSearch && matchesRole;
    });
  }, [teamMembersList, searchQuery, selectedRoleFilter]);

  // Pagination (clamped so deleting the last row of a page never leaves an empty page)
  const totalFiltered = filteredTeamMembers.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / TEAM_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * TEAM_PAGE_SIZE;
  const paginatedTeamMembers = filteredTeamMembers.slice(pageStart, pageStart + TEAM_PAGE_SIZE);

  const fontVars = `${fraunces.variable} ${inter.variable} ${plexMono.variable}`;
  const displayFont: React.CSSProperties = { fontFamily: "var(--font-display)" };
  const monoFont: React.CSSProperties = { fontFamily: "var(--font-mono)" };

  const ledgerEntries = [
    {
      label: "Total Team Members",
      value: directoryMetrics.totalCount,
      icon: UsersIcon,
      color: "#1E2620",
      border: "border-r border-[#E2DDCF]",
    },
    {
      label: "Active Accounts",
      value: directoryMetrics.activeCount,
      icon: UserCheck,
      color: "#3F6B4F",
      border: "border-r border-[#E2DDCF]",
    },
    {
      label: "Admins & Officers",
      value: directoryMetrics.adminsAndOfficersCount,
      icon: ShieldCheck,
      color: "#A9812F",
      border: "",
    },
  ];

  if (sessionLoading || !isPermissionAllowed || !currentAdminUser) {
    return (
      <div className={`${fontVars} min-h-screen bg-[#FAF9F5] pb-16`} style={{ fontFamily: "var(--font-body)" }}>
        <Header title="Team Directory" subtitle="Authenticating session credentials…" />
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="animate-pulse space-y-6">
            <div className="grid grid-cols-1 border border-[#E2DDCF] bg-white sm:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="border-[#E2DDCF] p-5 sm:border-r last:border-r-0">
                  <div className="h-3 w-24 bg-[#EDEAE0]" />
                  <div className="mt-4 h-8 w-10 bg-[#EDEAE0]" />
                </div>
              ))}
            </div>
            <div className="h-11 w-full bg-[#EDEAE0]" />
            <div className="h-96 w-full border border-[#E2DDCF] bg-white" />
          </div>
        </div>
      </div>
    );
  }

  const pagerBtn =
    "inline-flex items-center justify-center gap-1.5 border border-[#D9D4C6] bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-[#3A4239] transition hover:border-[#1E2620] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#D9D4C6]";

  return (
    <div className={`${fontVars} min-h-screen bg-[#FAF9F5] pb-16`} style={{ fontFamily: "var(--font-body)" }}>
      <Header
        title="Team Directory"
        subtitle="Manage confirmed accounts, assigned roles, and platform access control"
      />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* ─── Ledger strip ─────────────────────────────────────────────── */}
        <div className="mb-8 grid grid-cols-1 border border-[#E2DDCF] bg-white sm:grid-cols-3">
          {ledgerEntries.map((entry) => (
            <div key={entry.label} className={`p-5 ${entry.border}`}>
              <div className="flex items-center gap-1.5" style={{ color: entry.color }}>
                <entry.icon size={13} strokeWidth={2} />
                <p
                  className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8B9188]"
                  style={monoFont}
                >
                  {entry.label}
                </p>
              </div>
              <p
                className="mt-2 text-4xl italic leading-none"
                style={{ ...displayFont, color: entry.color }}
              >
                {entry.value}
              </p>
            </div>
          ))}
        </div>

        {/* ─── Toolbar & Filters ────────────────────────────────────────── */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            {/* Search Input */}
            <div className="relative max-w-md flex-1">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#8B9188]">
                <Search size={16} />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, or username…"
                className="w-full border border-[#D9D4C6] bg-white pl-10 pr-4 py-2.5 text-sm font-medium text-[#1E2620] placeholder:text-[#B3AF9F] transition focus:border-[#3F6B4F] focus:outline-none focus:ring-4 focus:ring-[#3F6B4F]/10"
              />
            </div>

            {/* Role Filter Selector */}
            <div className="relative min-w-[180px]">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#8B9188]">
                <Filter size={14} />
              </div>
              <select
                value={selectedRoleFilter}
                onChange={(e) => setSelectedRoleFilter(e.target.value)}
                className="w-full appearance-none border border-[#D9D4C6] bg-white pl-9 pr-8 py-2.5 text-sm font-medium text-[#3A4239] transition cursor-pointer focus:border-[#3F6B4F] focus:outline-none focus:ring-4 focus:ring-[#3F6B4F]/10"
              >
                <option value="ALL">All Roles</option>
                {ROLES.map((roleKey) => (
                  <option key={roleKey} value={roleKey}>
                    {ROLE_LABELS[roleKey] || roleKey}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Create User Button */}
          <Link
            href="/admin/team/new"
            className="inline-flex items-center justify-center gap-2 border border-[#3F6B4F]/40 bg-[#3F6B4F] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-white transition hover:bg-[#2C4B38] hover:border-[#2C4B38]"
          >
            <UserPlus size={14} />
            Create Member
          </Link>
        </div>

        {/* ─── Connection Error Banner ──────────────────────────────────── */}
        {fetchErrorMessage && (
          <div className="mb-6 flex items-center justify-between border border-[#B65C4B]/40 bg-[#B65C4B]/10 p-4 text-[#8B4136]">
            <div className="flex items-center gap-3">
              <AlertCircle size={18} />
              <p className="text-sm font-medium">{fetchErrorMessage}</p>
            </div>
            <button
              onClick={fetchTeamMembers}
              className="inline-flex items-center gap-1.5 border border-[#B65C4B]/40 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#8B4136] transition hover:bg-[#B65C4B] hover:text-white"
            >
              <RefreshCw size={13} />
              Retry Sync
            </button>
          </div>
        )}

        {/* ─── User Data Table ──────────────────────────────────────────── */}
        {isDataLoading ? (
          <div className="h-64 w-full animate-pulse border border-[#E2DDCF] bg-white" />
        ) : (
          <>
            <UserTable
              users={paginatedTeamMembers}
              currentUser={currentAdminUser}
              onUserUpdated={fetchTeamMembers}
            />

            {/* ─── Pagination ───────────────────────────────────────────── */}
            {totalFiltered > 0 && (
              <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
                <p className="text-xs text-[#7A8079]">
                  Showing{" "}
                  <span className="font-semibold text-[#1E2620]">
                    {pageStart + 1}–{Math.min(pageStart + TEAM_PAGE_SIZE, totalFiltered)}
                  </span>{" "}
                  of <span className="font-semibold text-[#1E2620]">{totalFiltered}</span> members
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                    disabled={safePage <= 1}
                    className={pagerBtn}
                  >
                    <ChevronLeft size={14} />
                    Previous
                  </button>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8B9188]" style={monoFont}>
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
                    disabled={safePage >= totalPages}
                    className={pagerBtn}
                  >
                    Next
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}