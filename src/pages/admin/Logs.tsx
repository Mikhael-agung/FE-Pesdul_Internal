import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useStaff } from "../../auth/StaffAuth";
import { useBranches } from "../../hooks/useBranches";
import { api } from "../../lib/api";
import { ACTION_LABEL, dateTime, ROLE_LABEL } from "../../lib/format";
import { detailLines } from "../../lib/logDetail";
import type { ActivityLog, PageMeta, StaffRole } from "../../lib/types";
import {
    buttonGhost,
    Empty,
    ErrorBox,
    Icon,
    inputClass,
    Loading,
} from "../../components/ui";

const VISIBLE_LINES = 5;

/** Isi stok sekaligus bisa mencatat puluhan menu dalam satu baris log. */
function DetailLines({ lines }: { lines: string[] }) {
    const paragraphs = lines.map((line, index) => <p key={index}>{line}</p>);
    if (lines.length <= VISIBLE_LINES) return paragraphs;
    return (
        <>
            {paragraphs.slice(0, VISIBLE_LINES)}
            <details>
                <summary className="cursor-pointer py-1 font-semibold text-on-surface">{lines.length - VISIBLE_LINES} lainnya</summary>
                {paragraphs.slice(VISIBLE_LINES)}
            </details>
        </>
    );
}

type LogsResponse = { data: ActivityLog[]; meta: PageMeta };

export default function Logs() {
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [role, setRole] = useState<"" | StaffRole>("");
    const [page, setPage] = useState(1);
    // Admin cabang selalu hanya menerima log cabangnya sendiri. Filter ini untuk Super Admin, sama dengan pemilih cabang di menu.
    const { staff, branch, setBranch } = useStaff();
    const { data: branches = [] } = useBranches();
    const canFilterBranch = staff?.role === "super_admin" && branches.length > 1;
    const showsBranch = canFilterBranch && !branch;
    const [pageBranch, setPageBranch] = useState(branch);
    if (pageBranch !== branch) {
        setPageBranch(branch);
        setPage(1);
    }

    const logsQuery = useQuery({
        queryKey: ["activity-logs", branch, from, to, role, page],
        placeholderData: keepPreviousData,
        queryFn: async () =>
            (
                await api.get("/internal/activity-logs", {
                    params: {
                        date_from: from || undefined,
                        date_to: to || undefined,
                        role: role || undefined,
                        page,
                        per_page: 20,
                    },
                })
            ).data as LogsResponse,
    });

    const rows = logsQuery.data?.data ?? [];
    const meta = logsQuery.data?.meta;
    const reset =
        <Value,>(set: (value: Value) => void) =>
            (value: Value) => {
                set(value);
                setPage(1);
            };

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="call-name text-4xl">Log Aktivitas</h1>
                <button onClick={() => logsQuery.refetch()} className={buttonGhost}>
                    <Icon name="refresh" />
                    Perbarui
                </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
                {canFilterBranch && (
                    <label className="flex flex-col gap-1.5 text-sm font-semibold">
                        Filter cabang
                        <select value={branch ?? ""} onChange={(event) => setBranch(event.target.value || null)} className={`${inputClass} w-48`}>
                            <option value="">Semua cabang</option>
                            {branches.map((option) => (
                                <option key={option.id} value={option.code}>
                                    {option.name}
                                    {!option.is_active && " (nonaktif)"}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                    Dari
                    <input
                        type="date"
                        value={from}
                        max={to || undefined}
                        onChange={(event) => reset(setFrom)(event.target.value)}
                        className={`${inputClass} w-40`}
                    />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                    Sampai
                    <input
                        type="date"
                        value={to}
                        min={from || undefined}
                        onChange={(event) => reset(setTo)(event.target.value)}
                        className={`${inputClass} w-40`}
                    />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                    Role
                    <select
                        value={role}
                        onChange={(event) => reset(setRole)(event.target.value as "" | StaffRole)}
                        className={`${inputClass} w-36`}
                    >
                        <option value="">Semua</option>
                        {(Object.keys(ROLE_LABEL) as StaffRole[]).map((role) => (
                            <option key={role} value={role}>
                                {ROLE_LABEL[role]}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            {logsQuery.isLoading && <Loading />}
            {logsQuery.isError && <ErrorBox onRetry={() => logsQuery.refetch()} />}
            {logsQuery.isSuccess && rows.length === 0 && (
                <Empty icon="history" text="Belum ada aktivitas." />
            )}

            {rows.length > 0 && (
                <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest">
                    <table className="w-full text-left text-sm">
                        <thead className="text-sm text-on-surface-variant">
                            <tr>
                                <th className="px-4 py-3">Waktu</th>
                                {showsBranch && <th className="px-4 py-3">Cabang</th>}
                                <th className="px-4 py-3">Karyawan</th>
                                <th className="px-4 py-3">Aksi</th>
                                <th className="px-4 py-3">Target</th>
                                <th className="px-4 py-3">Detail</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((log) => (
                                <tr
                                    key={log.id}
                                    className="border-t border-surface-container-high align-top"
                                >
                                    <td className="whitespace-nowrap px-4 py-2.5">
                                        {dateTime(log.created_at)}
                                    </td>
                                    {showsBranch && <td className="px-4 py-2.5">{log.branch ?? "Umum"}</td>}
                                    <td className="px-4 py-2.5">
                                        {log.employee && <p className="font-semibold">{log.employee.name}</p>}
                                        <p className={log.employee ? "text-xs text-on-surface-variant" : ""}>{ROLE_LABEL[log.role]}</p>
                                    </td>
                                    <td className="px-4 py-2.5 font-semibold">
                                        {ACTION_LABEL[log.action] ?? log.action}
                                    </td>
                                    <td className="px-4 py-2.5">{log.target ?? "-"}</td>
                                    <td className="max-w-xs break-words px-4 py-2.5 text-xs text-on-surface-variant">
                                        <DetailLines lines={detailLines(log.action, log.detail)} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {meta && meta.last_page > 1 && (
                <div className="flex items-center justify-between">
                    <button
                        onClick={() => setPage((current) => current - 1)}
                        disabled={page <= 1}
                        className={buttonGhost}
                    >
                        Sebelumnya
                    </button>
                    <span className="text-sm text-on-surface-variant">
                        Halaman {meta.current_page} dari {meta.last_page}
                    </span>
                    <button
                        onClick={() => setPage((current) => current + 1)}
                        disabled={page >= meta.last_page}
                        className={buttonGhost}
                    >
                        Berikutnya
                    </button>
                </div>
            )}
        </div>
    );
}
