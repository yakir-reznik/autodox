<template>
	<!-- Loading state -->
	<div v-if="pending" class="flex items-center justify-center py-12">
		<Icon name="svg-spinners:ring-resize" class="h-8 w-8 text-blue-500" />
	</div>

	<!-- Error state -->
	<div v-else-if="error" class="rounded-lg bg-red-50 p-6 text-center">
		<Icon name="heroicons:exclamation-circle" class="mx-auto h-12 w-12 text-red-500" />
		<p class="mt-2 text-red-700">Failed to load submissions</p>
		<BaseButton variant="secondary" class="mt-4" @click="emit('refresh')">
			Try Again
		</BaseButton>
	</div>

	<!-- Empty state -->
	<div
		v-else-if="!submissions || submissions.length === 0"
		class="rounded-lg border-2 border-dashed border-gray-300 bg-white p-12 text-center"
	>
		<Icon name="heroicons:inbox" class="mx-auto text-6xl text-gray-400" />
		<h3 class="mt-4 text-lg font-medium text-gray-900">אין עדיין הגשות</h3>
		<p class="mt-2 text-gray-500">
			<slot name="empty-message">עדיין לא התקבלו הגשות להצגה.</slot>
		</p>
	</div>

	<!-- Submissions table -->
	<template v-else>
		<div class="overflow-x-auto rounded-lg bg-white shadow">
			<table class="w-full">
				<thead class="border-b border-gray-200 bg-gray-50">
					<tr>
						<th
							class="px-6 py-3 text-right text-sm font-medium text-gray-700 whitespace-nowrap"
						>
							שם הגשה
						</th>
						<th
							v-if="showExternalIdColumn"
							class="px-6 py-3 text-right text-sm font-medium text-gray-700 whitespace-nowrap"
						>
							מזהה חיצוני
						</th>
						<th
							v-if="showFormColumn"
							class="px-6 py-3 text-right text-sm font-medium text-gray-700 whitespace-nowrap"
						>
							טופס
						</th>
						<th
							class="px-6 py-3 text-right text-sm font-medium text-gray-700 whitespace-nowrap"
						>
							סטטוס
						</th>

						<th
							class="px-6 py-3 text-right text-sm font-medium text-gray-700 whitespace-nowrap"
						>
							נוצר ב
						</th>
						<th
							v-if="showSubmittedAtColumn"
							class="px-6 py-3 text-right text-sm font-medium text-gray-700 whitespace-nowrap"
						>
							הוגש ב
						</th>
						<th
							class="px-6 py-3 text-right text-sm font-medium text-gray-700 whitespace-nowrap"
						>
							פעולות
						</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-gray-200">
					<tr
						v-for="submission in submissions"
						:key="submission.id"
						class="hover:bg-gray-50"
					>
						<td class="px-6 py-4 text-sm text-gray-900 max-w-32">
							<span class="block truncate" :title="submission.name ?? '-'">{{
								submission.name ?? "-"
							}}</span>
						</td>
						<td
							v-if="showExternalIdColumn"
							class="px-6 py-4 text-left text-sm text-gray-600 max-w-36"
							dir="ltr"
						>
							<span class="block truncate" :title="submission.externalId ?? '-'">
								{{ submission.externalId ?? "-" }}
							</span>
						</td>
						<td v-if="showFormColumn" class="px-6 py-4 text-sm max-w-32">
							<NuxtLink
								:to="`/manage/submissions/form/${submission.formId}`"
								class="block truncate text-blue-600 hover:text-blue-800 hover:underline"
								:title="submission.formTitle ?? `Form #${submission.formId}`"
							>
								{{ submission.formTitle ?? `Form #${submission.formId}` }}
							</NuxtLink>
						</td>
						<td class="px-6 py-4 text-sm whitespace-nowrap">
							<div class="flex items-center gap-2">
								<span
									class="rounded-full px-2.5 py-0.5 text-xs font-medium"
									:class="statusColors[submission.status]"
								>
									{{ statusLabels[submission.status] }}
								</span>
								<span
									v-if="submission.isPublic"
									class="rounded-full bg-purple-100 text-purple-800 px-2 py-0.5 text-xs font-medium flex items-center gap-1"
									title="הגשה ציבורית"
								>
									<Icon name="heroicons:globe-alt" class="h-3 w-3" />
									ציבורי
								</span>
								<span
									v-if="submission.isArchived"
									class="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-xs font-medium flex items-center gap-1"
									title="הגשה בארכיון"
								>
									<Icon name="heroicons:archive-box" class="h-3 w-3" />
									ארכיון
								</span>
							</div>
						</td>

						<td class="px-6 py-4 text-sm text-gray-600 whitespace-nowrap">
							{{ formatDate(submission.createdAt) }}
						</td>
						<td
							v-if="showSubmittedAtColumn"
							class="px-6 py-4 text-sm text-gray-600 whitespace-nowrap"
						>
							{{ submission.submittedAt ? formatDate(submission.submittedAt) : "-" }}
						</td>
						<td class="px-6 py-4 text-sm whitespace-nowrap">
							<div class="flex gap-2 items-center">
								<NuxtLink :to="`/manage/submission-details/${submission.token}`">
									<UiButton size="sm">
										<Icon name="heroicons:eye" class="h-4 w-4" />
										הצג פרטים
									</UiButton>
								</NuxtLink>
								<BaseButton
									v-if="
										!['submitted', 'locked', 'expired'].includes(submission.status) &&
										!submission.isArchived
									"
									variant="secondary"
									size="sm"
									@click="openFillUrl(submission.formId, submission.token)"
								>
									<Icon
										name="heroicons:arrow-top-right-on-square"
										class="h-4 w-4"
									/>
									הצגת טופס
								</BaseButton>
								<UiDropdownMenu dir="rtl">
									<UiDropdownMenuTrigger as-child>
										<BaseButton variant="secondary" size="sm">
											<Icon
												name="heroicons:ellipsis-vertical"
												class="h-4 w-4"
											/>
											פעולות נוספות
										</BaseButton>
									</UiDropdownMenuTrigger>
									<UiDropdownMenuContent align="end" class="w-52">
										<UiDropdownMenuItem
											@click="
												copyFormLink(submission.formId, submission.token)
											"
										>
											<Icon name="heroicons:link" class="h-4 w-4 ml-2" />
											העתק קישור לטופס
										</UiDropdownMenuItem>
										<UiDropdownMenuItem @click="copyToken(submission.token)">
											<Icon
												name="heroicons:clipboard-document"
												class="h-4 w-4 ml-2"
											/>
											העתק טוקן
										</UiDropdownMenuItem>
										<UiDropdownMenuItem @click="copySubmissionId(submission.id)">
											<Icon
												name="heroicons:hashtag"
												class="h-4 w-4 ml-2"
											/>
											העתק מזהה הגשה ({{ submission.id }})
										</UiDropdownMenuItem>
										<UiDropdownMenuItem
											:disabled="downloadingPdfs.has(submission.token)"
											@click="downloadPDF(submission.token)"
										>
											<Icon
												:name="
													downloadingPdfs.has(submission.token)
														? 'svg-spinners:ring-resize'
														: 'heroicons:arrow-down-tray'
												"
												class="h-4 w-4 ml-2"
											/>
											הורד PDF
										</UiDropdownMenuItem>
										<UiDropdownMenuItem as-child>
											<NuxtLink
												:to="`/print/${submission.token}`"
												target="_blank"
												class="flex items-center w-full"
											>
												<Icon
													name="heroicons:printer"
													class="h-4 w-4 ml-2"
												/>
												תצוגת הדפסה
											</NuxtLink>
										</UiDropdownMenuItem>
										<UiDropdownMenuSeparator />
										<UiDropdownMenuItem @click="toggleArchive(submission)">
											<Icon
												:name="
													submission.isArchived
														? 'heroicons:archive-box-x-mark'
														: 'heroicons:archive-box-arrow-down'
												"
												class="h-4 w-4 ml-2"
											/>
											{{
												submission.isArchived
													? "שחזור מארכיון"
													: "העברה לארכיון"
											}}
										</UiDropdownMenuItem>
										<UiDropdownMenuItem @click="openRenameModal(submission)">
											<Icon name="heroicons:pencil" class="h-4 w-4 ml-2" />
											שינוי שם הגשה
										</UiDropdownMenuItem>
									</UiDropdownMenuContent>
								</UiDropdownMenu>
							</div>
						</td>
					</tr>
				</tbody>
			</table>
		</div>

		<FormListPagination
			v-model:page="page"
			:pagination="pagination"
			entity-label="הגשות"
		/>
	</template>

	<!-- Rename Modal -->
	<UiDialog v-model:open="showRenameModal">
		<UiDialogContent class="sm:max-w-md" dir="rtl">
			<UiDialogHeader>
				<UiDialogTitle>שינוי שם הגשה</UiDialogTitle>
				<UiDialogDescription>הזן שם חדש להגשה</UiDialogDescription>
			</UiDialogHeader>
			<div class="py-2">
				<UiInput
					v-model="renameName"
					placeholder="שם ההגשה"
					class="w-full"
					@keydown.enter="submitRename"
				/>
			</div>
			<UiDialogFooter class="flex gap-2 justify-start flex-row-reverse">
				<UiButton :disabled="renaming" @click="submitRename">
					<Icon v-if="renaming" name="svg-spinners:ring-resize" class="h-4 w-4" />
					שמור
				</UiButton>
				<UiButton variant="outline" @click="showRenameModal = false">ביטול</UiButton>
			</UiDialogFooter>
		</UiDialogContent>
	</UiDialog>
</template>

<script setup lang="ts">
	import type { FormListPaginationInfo } from "~/types/FormListItem";
	import { type Submission, statusColors, statusLabels } from "~/types/Submission";

	withDefaults(
		defineProps<{
			submissions: (Submission & { formTitle?: string })[];
			pagination?: FormListPaginationInfo;
			pending: boolean;
			error: any;
			showFormColumn?: boolean;
			showExternalIdColumn?: boolean;
			showSubmittedAtColumn?: boolean;
		}>(),
		{
			showFormColumn: false,
			showExternalIdColumn: false,
			showSubmittedAtColumn: true,
		},
	);

	const page = defineModel<number>("page", { required: true });
	const emit = defineEmits<{ refresh: [] }>();

	const toasts = useToasts();

	const downloadingPdfs = ref<Set<string>>(new Set());

	const showRenameModal = ref(false);
	const renameTarget = ref<Submission | null>(null);
	const renameName = ref("");
	const renaming = ref(false);

	function formatDate(dateString: string) {
		return new Date(dateString).toLocaleDateString("he-IL", {
			year: "numeric",
			month: "short",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		});
	}

	function openFillUrl(formId: number, token: string) {
		const fillUrl = `${window.location.origin}/fill/${formId}?token=${token}`;
		window.open(fillUrl, "_blank");
	}

	async function copyFormLink(formId: number, token: string) {
		const url = `${window.location.origin}/fill/${formId}?token=${token}`;
		await navigator.clipboard.writeText(url);
		toasts.add({ title: "הקישור הועתק", theme: "success", duration: 2000 });
	}

	async function copyToken(token: string) {
		await navigator.clipboard.writeText(token);
		toasts.add({ title: "הטוקן הועתק", theme: "success", duration: 2000 });
	}

	async function copySubmissionId(id: number) {
		await navigator.clipboard.writeText(String(id));
		toasts.add({ title: "מזהה ההגשה הועתק", theme: "success", duration: 2000 });
	}

	function downloadPDF(token: string) {
		if (downloadingPdfs.value.has(token)) return;

		try {
			downloadingPdfs.value.add(token);

			const link = document.createElement("a");
			link.href = `/api/submissions/${token}/download-pdf`;
			link.download = `submission-${token}-${new Date().toISOString().split("T")[0]}.pdf`;
			document.body.appendChild(link);
			link.click();
			document.body.removeChild(link);

			toasts.add({
				title: "מוריד PDF...",
				theme: "success",
				duration: 2000,
			});
		} catch (err) {
			console.error("Failed to download PDF:", err);
			toasts.add({
				title: "שגיאה: לא ניתן להוריד PDF",
				theme: "error",
				duration: 3000,
			});
		} finally {
			setTimeout(() => {
				downloadingPdfs.value.delete(token);
			}, 1000);
		}
	}

	function openRenameModal(submission: Submission) {
		renameTarget.value = submission;
		renameName.value = submission.name ?? "";
		showRenameModal.value = true;
	}

	async function submitRename() {
		if (!renameTarget.value || !renameName.value.trim()) return;
		renaming.value = true;
		try {
			await $fetch(`/api/submissions/${renameTarget.value.token}/rename`, {
				method: "PATCH",
				body: { name: renameName.value.trim() },
			});
			toasts.add({ title: "שם ההגשה עודכן", theme: "success", duration: 2000 });
			showRenameModal.value = false;
			emit("refresh");
		} catch {
			toasts.add({ title: "שגיאה: לא ניתן לשנות שם", theme: "error", duration: 3000 });
		} finally {
			renaming.value = false;
		}
	}

	async function toggleArchive(submission: Submission) {
		await $fetch(`/api/submissions/${submission.token}/archive`, { method: "PATCH" });
		emit("refresh");
	}
</script>
