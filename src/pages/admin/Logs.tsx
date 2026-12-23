import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { ACTION_LABEL, dateTime, ROLE_LABEL } from "../../lib/format";
import type { ActivityLog, PageMeta, StaffRole } from "../../lib/types";
import {
    btnGhost,
    Empty,
    ErrorBox,
    Icon,
    inputCls,
    Loading,
} from "../../components/ui";

type Res = { data: ActivityLog[]; meta: PageMeta };

const detailText = (d: ActivityLog["detail"]) =>
    d && Object.keys(d).length ? JSON.stringify(d) : "";

export default function Logs() {
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [role, setRole] = useState<"" | StaffRole>("");
    const [page, setPage] = useState(1);

    const q = useQuery({
        queryKey: ["activity-logs", from, to, role, page],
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
            ).data as Res,
    });

    const rows = q.data?.data ?? [];
    const meta = q.data?.meta;
    const reset =
        <T,>(set: (v: T) => void) =>
            (v: T) => {
                set(v);
                setPage(1);
            };

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-headline text-xl font-extrabold">Log Aktivitas</h1>
                <button onClick={() => q.refetch()} className={btnGhost}>
                    <Icon name="refresh" />
                    Perbarui
                </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-xs font-semibold">
                    Dari
                    <input
                        type="date"
                        value={from}
                        max={to || undefined}
                        onChange={(e) => reset(setFrom)(e.target.value)}
                        className={`${inputCls} w-40`}
                    />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                    Sampai
                    <input
                        type="date"
                        value={to}
                        min={from || undefined}
                        onChange={(e) => reset(setTo)(e.target.value)}
                        className={`${inputCls} w-40`}
                    />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                    Role
                    <select
                        value={role}
                        onChange={(e) => reset(setRole)(e.target.value as "" | StaffRole)}
                        className={`${inputCls} w-36`}
                    >
                        <option value="">Semua</option>
                        {(Object.keys(ROLE_LABEL) as StaffRole[]).map((r) => (
                            <option key={r} value={r}>
                                {ROLE_LABEL[r]}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            {q.isLoading && <Loading />}
            {q.isError && <ErrorBox onRetry={() => q.refetch()} />}
            {q.isSuccess && rows.length === 0 && (
                <Empty icon="history" text="Belum ada aktivitas." />
            )}

            {rows.length > 0 && (
                <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest shadow-sm">
                    <table className="w-full text-left text-sm">
                        <thead className="text-xs text-on-surface-variant">
                            <tr>
                                <th className="px-4 py-3">Waktu</th>
                                <th className="px-4 py-3">Karyawan</th>
                                <th className="px-4 py-3">Aksi</th>
                                <th className="px-4 py-3">Target</th>
                                <th className="px-4 py-3">Detail</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((l) => (
                                <tr
                                    key={l.id}
                                    className="border-t border-surface-container-high align-top"
                                >
                                    <td className="whitespace-nowrap px-4 py-2.5">
                                        {dateTime(l.created_at)}
                                    </td>
                                    <td className="px-4 py-2.5">
                                        {l.employee && <p className="font-semibold">{l.employee.name}</p>}
                                        <p className={l.employee ? "text-xs text-on-surface-variant" : ""}>{ROLE_LABEL[l.role]}</p>
                                    </td>
                                    <td className="px-4 py-2.5 font-semibold">
                                        {ACTION_LABEL[l.action] ?? l.action}
                                    </td>
                                    <td className="px-4 py-2.5">{l.target ?? "-"}</td>
                                    <td className="max-w-xs break-words px-4 py-2.5 text-xs text-on-surface-variant">
                                        {detailText(l.detail)}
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
                        onClick={() => setPage((p) => p - 1)}
                        disabled={page <= 1}
                        className={btnGhost}
                    >
                        Sebelumnya
                    </button>
                    <span className="text-sm text-on-surface-variant">
                        Halaman {meta.current_page} dari {meta.last_page}
                    </span>
                    <button
                        onClick={() => setPage((p) => p + 1)}
                        disabled={page >= meta.last_page}
                        className={btnGhost}
                    >
                        Berikutnya
                    </button>
                </div>
            )}
        </div>
    );
}
