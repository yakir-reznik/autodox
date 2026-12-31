import { submissionStatuses } from "~/types/Submission";
import type { SubmissionStatusSummary } from "~/types/reports";

export function formatReportPercent(value: number | undefined) {
	return `${(value ?? 0).toFixed(1).replace(".0", "")}%`;
}

export function formatReportDuration(seconds: number | null | undefined) {
	if (seconds == null) return "-";
	if (seconds < 60) return `${seconds} שנ׳`;
	const minutes = Math.round(seconds / 60);
	if (minutes < 60) return `${minutes} דק׳`;
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return rest ? `${hours} שע׳ ${rest} דק׳` : `${hours} שע׳`;
}

export function sumReportRows(rows: SubmissionStatusSummary[]) {
	const totals = {
		pending: 0,
		in_progress: 0,
		submitted: 0,
		locked: 0,
		expired: 0,
		total: 0,
		startedCount: 0,
		submittedCount: 0,
	};

	for (const row of rows) {
		for (const status of submissionStatuses) totals[status] += row[status];
		totals.total += row.total;
		totals.startedCount += row.startedCount;
		totals.submittedCount += row.submittedCount;
	}

	const completionRate = totals.total > 0 ? (totals.submittedCount / totals.total) * 100 : 0;
	return { ...totals, completionRate };
}
