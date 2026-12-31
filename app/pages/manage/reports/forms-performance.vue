<script setup lang="ts">
	import { statusColors, statusLabels, submissionStatuses } from "~/types/Submission";
	import type { FormPerformanceRow } from "~/types/reports";

	useHead({ title: "ביצועי טפסים - Autodox" });

	definePageMeta({
		layout: "management-panel",
		heading: "ביצועי טפסים",
		breadcrumbs: [
			{ label: "ניהול טפסים", to: "/manage" },
			{ label: "דוח״ות", to: "/manage/reports" },
			{ label: "ביצועי טפסים" },
		],
	});

	const dateRange = useReportDateRange();
	const { appliedFrom, appliedTo } = dateRange;

	const { data: rows, pending } = await useFetch<FormPerformanceRow[]>(
		"/api/admin/reports/forms-performance",
		{
			query: computed(() => ({
				from: appliedFrom.value,
				to: appliedTo.value,
			})),
		},
	);

	const reportRows = computed(() => rows.value ?? []);
	const { sortedRows, sortBy, sortIcon } = useReportSorting<FormPerformanceRow>(
		reportRows,
		"total",
		"desc",
	);

	const totals = computed(() => sumReportRows(reportRows.value));
</script>

<template>
	<main>
		<ReportsDateFilter :range="dateRange" class="mb-6" @apply="dateRange.applyFilters" />

		<div v-if="pending" class="flex items-center justify-center py-12">
			<Icon name="svg-spinners:ring-resize" class="h-8 w-8 text-blue-500" />
		</div>
		<div v-else-if="!reportRows.length" class="bg-white rounded-lg shadow p-12 text-center text-gray-500">
			<Icon name="heroicons:table-cells" class="mx-auto h-12 w-12 text-gray-300 mb-3" />
			<p>לא נמצאו תוצאות עבור טווח התאריכים שנבחר</p>
		</div>
		<div v-else class="bg-white rounded-lg shadow overflow-x-auto max-w-7xl">
			<table class="min-w-full divide-y divide-gray-200 text-sm">
				<thead class="bg-gray-50">
					<tr>
						<th class="px-4 py-3 text-right font-medium text-gray-500">
							<button class="inline-flex items-center gap-1" @click="sortBy('formName')">
								שם טופס
								<Icon :name="sortIcon('formName')" class="h-4 w-4" />
							</button>
						</th>
						<th class="px-4 py-3 text-right font-medium text-gray-500">
							<button class="inline-flex items-center gap-1" @click="sortBy('formId')">
								מזהה טופס
								<Icon :name="sortIcon('formId')" class="h-4 w-4" />
							</button>
						</th>
						<th v-for="status in submissionStatuses" :key="status" class="px-4 py-3 text-center">
							<button class="inline-flex items-center gap-1" @click="sortBy(status)">
								<span :class="['inline-flex rounded-full px-2 py-0.5 text-xs font-medium', statusColors[status]]">
									{{ statusLabels[status] }}
								</span>
								<Icon :name="sortIcon(status)" class="h-4 w-4 text-gray-400" />
							</button>
						</th>
						<th class="px-4 py-3 text-center font-medium text-gray-500">
							<button class="inline-flex items-center gap-1" @click="sortBy('startedCount')">
								התחילו
								<Icon :name="sortIcon('startedCount')" class="h-4 w-4" />
							</button>
						</th>
						<th class="px-4 py-3 text-center font-medium text-gray-500">
							<button class="inline-flex items-center gap-1" @click="sortBy('submittedCount')">
								השלימו
								<Icon :name="sortIcon('submittedCount')" class="h-4 w-4" />
							</button>
						</th>
						<th class="px-4 py-3 text-center font-medium text-gray-500">
							<button class="inline-flex items-center gap-1" @click="sortBy('completionRate')">
								השלמה
								<Icon :name="sortIcon('completionRate')" class="h-4 w-4" />
							</button>
						</th>
						<th class="px-4 py-3 text-center font-medium text-gray-500">
							<button class="inline-flex items-center gap-1" @click="sortBy('avgFillTimeSeconds')">
								זמן מילוי ממוצע
								<Icon :name="sortIcon('avgFillTimeSeconds')" class="h-4 w-4" />
							</button>
						</th>
						<th class="px-4 py-3 text-center font-medium text-gray-500">
							<button class="inline-flex items-center gap-1" @click="sortBy('total')">
								סה״כ
								<Icon :name="sortIcon('total')" class="h-4 w-4" />
							</button>
						</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-gray-100">
					<tr v-for="row in sortedRows" :key="row.formId" class="hover:bg-gray-50">
						<td class="px-4 py-3 font-medium text-gray-900">{{ row.formName }}</td>
						<td class="px-4 py-3 text-gray-500">{{ row.formId }}</td>
						<td v-for="status in submissionStatuses" :key="status" class="px-4 py-3 text-center text-gray-700">
							{{ row[status] }}
						</td>
						<td class="px-4 py-3 text-center text-gray-700">{{ row.startedCount }}</td>
						<td class="px-4 py-3 text-center text-gray-700">{{ row.submittedCount }}</td>
						<td class="px-4 py-3 text-center text-gray-700">{{ formatReportPercent(row.completionRate) }}</td>
						<td class="px-4 py-3 text-center text-gray-700">{{ formatReportDuration(row.avgFillTimeSeconds) }}</td>
						<td class="px-4 py-3 text-center font-semibold text-gray-900">{{ row.total }}</td>
					</tr>
				</tbody>
				<tfoot class="bg-gray-50">
					<tr class="font-semibold text-gray-900">
						<td class="px-4 py-3" colspan="2">סה״כ</td>
						<td v-for="status in submissionStatuses" :key="status" class="px-4 py-3 text-center">
							{{ totals[status] }}
						</td>
						<td class="px-4 py-3 text-center">{{ totals.startedCount }}</td>
						<td class="px-4 py-3 text-center">{{ totals.submittedCount }}</td>
						<td class="px-4 py-3 text-center">{{ formatReportPercent(totals.completionRate) }}</td>
						<td class="px-4 py-3 text-center">-</td>
						<td class="px-4 py-3 text-center">{{ totals.total }}</td>
					</tr>
				</tfoot>
			</table>
		</div>
	</main>
</template>
