<script setup lang="ts">
	import { statusColors, statusLabels, submissionStatuses } from "~/types/Submission";
	import type { FormExternalIdPerformanceRow } from "~/types/reports";

	useHead({ title: "פירוט לפי טופס ומזהה חיצוני - Autodox" });

	definePageMeta({
		layout: "management-panel",
		heading: "פירוט לפי טופס ומזהה חיצוני",
		breadcrumbs: [
			{ label: "ניהול טפסים", to: "/manage" },
			{ label: "דוח״ות", to: "/manage/reports" },
			{ label: "פירוט לפי טופס ומזהה חיצוני" },
		],
	});

	const allExternalIdsValue = "__all__";
	const selectedExternalId = ref<string>(allExternalIdsValue);
	const appliedExternalId = ref<string>(allExternalIdsValue);

	const dateRange = useReportDateRange();
	const { appliedFrom, appliedTo } = dateRange;

	const { data: externalIds } = await useFetch<{ externalId: string }[]>(
		"/api/admin/reports/external-ids",
	);

	const { data: rows, pending } = await useFetch<FormExternalIdPerformanceRow[]>(
		"/api/admin/reports/submissions-by-external-id",
		{
			query: computed(() => ({
				externalId:
					appliedExternalId.value === allExternalIdsValue
						? undefined
						: appliedExternalId.value,
				from: appliedFrom.value,
				to: appliedTo.value,
			})),
		},
	);

	const reportRows = computed(() => rows.value ?? []);
	const { sortedRows, sortBy, sortIcon } = useReportSorting<FormExternalIdPerformanceRow>(
		reportRows,
		"formName",
		"asc",
	);

	const totals = computed(() => sumReportRows(reportRows.value));

	function applyFilters() {
		if (!dateRange.applyFilters()) return;
		appliedExternalId.value = selectedExternalId.value;
	}
</script>

<template>
	<main>
		<ReportsDateFilter :range="dateRange" class="mb-6" @apply="applyFilters">
			<div class="flex flex-col gap-1 mb-4 ml-4">
				<label class="text-sm font-medium text-gray-700">מזהה חיצוני</label>
				<p v-if="!externalIds?.length" class="text-sm text-gray-400">אין מזהים חיצוניים זמינים</p>
				<UiSelect v-else v-model="selectedExternalId">
					<UiSelectTrigger class="w-48">
						<UiSelectValue placeholder="כל המזהים" />
					</UiSelectTrigger>
					<UiSelectContent>
						<UiSelectItem :value="allExternalIdsValue">כל המזהים</UiSelectItem>
						<UiSelectItem v-for="item in externalIds" :key="item.externalId" :value="item.externalId">
							{{ item.externalId }}
						</UiSelectItem>
					</UiSelectContent>
				</UiSelect>
			</div>
		</ReportsDateFilter>

		<div v-if="pending" class="flex items-center justify-center py-12">
			<Icon name="svg-spinners:ring-resize" class="h-8 w-8 text-blue-500" />
		</div>
		<div v-else-if="!reportRows.length" class="bg-white rounded-lg shadow p-12 text-center text-gray-500">
			<Icon name="heroicons:table-cells" class="mx-auto h-12 w-12 text-gray-300 mb-3" />
			<p>לא נמצאו תוצאות עבור הפילטרים שנבחרו</p>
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
						<th class="px-4 py-3 text-right font-medium text-gray-500">
							<button class="inline-flex items-center gap-1" @click="sortBy('externalId')">
								מזהה חיצוני
								<Icon :name="sortIcon('externalId')" class="h-4 w-4" />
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
								סה"כ
								<Icon :name="sortIcon('total')" class="h-4 w-4" />
							</button>
						</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-gray-100">
					<tr v-for="row in sortedRows" :key="`${row.formId}-${row.externalId ?? '__empty__'}`" class="hover:bg-gray-50">
						<td class="px-4 py-3 font-medium text-gray-900">{{ row.formName }}</td>
						<td class="px-4 py-3 text-gray-500">{{ row.formId }}</td>
						<td class="px-4 py-3 text-gray-500">{{ row.externalId ?? "-" }}</td>
						<td v-for="status in submissionStatuses" :key="status" class="px-4 py-3 text-center text-gray-700">
							{{ row[status] }}
						</td>
						<td class="px-4 py-3 text-center text-gray-700">{{ formatReportPercent(row.completionRate) }}</td>
						<td class="px-4 py-3 text-center text-gray-700">{{ formatReportDuration(row.avgFillTimeSeconds) }}</td>
						<td class="px-4 py-3 text-center font-semibold text-gray-900">{{ row.total }}</td>
					</tr>
				</tbody>
				<tfoot class="bg-gray-50">
					<tr class="font-semibold text-gray-900">
						<td class="px-4 py-3" colspan="3">סה"כ</td>
						<td v-for="status in submissionStatuses" :key="status" class="px-4 py-3 text-center">
							{{ totals[status] }}
						</td>
						<td class="px-4 py-3 text-center">{{ formatReportPercent(totals.completionRate) }}</td>
						<td class="px-4 py-3 text-center">-</td>
						<td class="px-4 py-3 text-center">{{ totals.total }}</td>
					</tr>
				</tfoot>
			</table>
		</div>
	</main>
</template>
