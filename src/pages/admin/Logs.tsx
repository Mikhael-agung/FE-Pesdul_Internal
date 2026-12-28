import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useStaff } from "../../auth/StaffAuth";
import { useBranches } from "../../hooks/useBranches";
import { api } from "../../lib/api";
import { actionLabels, dateTime, roleLabels } from "../../lib/format";
import { detailLines, targetText } from "../../lib/logDetail";
import type { ActivityLog, PageMeta, StaffRole } from "../../lib/types";
import { Pager } from "../../components/Pager";
import {
    buttonGhost,
    Empty,
    ErrorBox,
    Icon,
    inputClass,
    Loading,
} from "../../components/ui";
import { text } from "../../lib/language";

const VISIBLE_LINES = 5;

/** Isi stok sekaligus bisa mencatat puluhan menu dalam satu baris log. */
function DetailLines({ lines }: { lines: string[] }) {
    const paragraphs = lines.map((line, index) => <p key={index}>{line}</p>);
    if (lines.length <= VISIBLE_LINES) return paragraphs;
    return (
        <>
            {paragraphs.slice(0, VISIBLE_LINES)}
            <details>
                <summary className="cursor-pointer py-1 font-semibold text-on-surface">{text.log.more(lines.length - VISIBLE_LINES)}</summary>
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
                <h1 className="call-name text-4xl">{text.nav.activityLog}</h1>
                <button onClick={() => logsQuery.refetch()} className={buttonGhost}>
                    <Icon name="refresh" />
                    {text.common.refresh}
                </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
                {canFilterBranch && (
                    <label className="flex flex-col gap-1.5 text-sm font-semibold">
                        {text.log.filterBranch}
                        <select value={branch ?? ""} onChange={(event) => setBranch(event.target.value || null)} className={`${inputClass} w-48`}>
                            <option value="">{text.common.allBranches}</option>
                            {branches.map((option) => (
                                <option key={option.id} value={option.code}>
                                    {option.name}
                                    {!option.is_active && ` ${text.common.inactiveNote}`}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                    {text.common.from}
                    <input
                        type="date"
                        value={from}
                        max={to || undefined}
                        onChange={(event) => reset(setFrom)(event.target.value)}
                        className={`${inputClass} w-40`}
                    />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                    {text.common.to}
                    <input
                        type="date"
                        value={to}
                        min={from || undefined}
                        onChange={(event) => reset(setTo)(event.target.value)}
                        className={`${inputClass} w-40`}
                    />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                    {text.log.roleFilter}
                    <select
                        value={role}
                        onChange={(event) => reset(setRole)(event.target.value as "" | StaffRole)}
                        className={`${inputClass} w-36`}
                    >
                        <option value="">{text.common.all}</option>
                        {(Object.keys(roleLabels()) as StaffRole[]).map((role) => (
                            <option key={role} value={role}>
                                {roleLabels()[role]}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            {logsQuery.isLoading && <Loading />}
            {logsQuery.isError && <ErrorBox onRetry={() => logsQuery.refetch()} />}
            {logsQuery.isSuccess && rows.length === 0 && (
                <Empty icon="history" text={text.log.empty} />
            )}

            {rows.length > 0 && (
                <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest">
                    <table className="w-full text-left text-sm">
                        <thead className="text-sm text-on-surface-variant">
                            <tr>
                                <th className="px-4 py-3">{text.log.time}</th>
                                {showsBranch && <th className="px-4 py-3">{text.common.branch}</th>}
                                <th className="px-4 py-3">{text.log.employee}</th>
                                <th className="px-4 py-3">{text.log.action}</th>
                                <th className="px-4 py-3">{text.log.target}</th>
                                <th className="px-4 py-3">{text.log.detail}</th>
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
                                    {showsBranch && <td className="px-4 py-2.5">{log.branch ?? text.log.general}</td>}
                                    <td className="px-4 py-2.5">
                                        {log.employee && <p className="font-semibold">{log.employee.name}</p>}
                                        <p className={log.employee ? "text-xs text-on-surface-variant" : ""}>{roleLabels()[log.role]}</p>
                                    </td>
                                    <td className="px-4 py-2.5 font-semibold">
                                        {actionLabels()[log.action] ?? log.action}
                                    </td>
                                    <td className="px-4 py-2.5">{targetText(log.action, log.target)}</td>
                                    <td className="max-w-xs break-words px-4 py-2.5 text-xs text-on-surface-variant">
                                        <DetailLines lines={detailLines(log.action, log.detail)} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <Pager meta={meta} page={page} onChange={setPage} />
        </div>
    );
}
