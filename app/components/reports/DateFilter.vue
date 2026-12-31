<script setup lang="ts">
	const props = defineProps<{ range: ReturnType<typeof useReportDateRange> }>();
	const emit = defineEmits<{ apply: [] }>();

	const { selectedPreset, fromDate, toDate, rangeError, canApply, applyPreset } = props.range;
</script>

<template>
	<div class="bg-white rounded-lg shadow p-4">
		<div class="flex flex-wrap items-end gap-4">
			<slot />
			<div class="flex flex-col gap-1">
				<label class="text-sm font-medium text-gray-700">טווח מהיר</label>
				<UiSelect v-model="selectedPreset" @update:model-value="applyPreset(selectedPreset)">
					<UiSelectTrigger class="w-48 bg-white">
						<UiSelectValue placeholder="בחר טווח" />
					</UiSelectTrigger>
					<UiSelectContent>
						<UiSelectItem v-for="preset in reportDatePresets" :key="preset.value" :value="preset.value">
							{{ preset.label }}
						</UiSelectItem>
					</UiSelectContent>
				</UiSelect>
			</div>
			<div class="flex flex-col gap-1">
				<label class="text-sm font-medium text-gray-700">מתאריך</label>
				<input v-model="fromDate" type="date" class="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
			</div>
			<div class="flex flex-col gap-1">
				<label class="text-sm font-medium text-gray-700">עד תאריך</label>
				<input v-model="toDate" type="date" class="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
			</div>
			<BaseButton variant="primary" :disabled="!canApply" @click="emit('apply')">החל</BaseButton>
		</div>
		<p v-if="rangeError" class="mt-2 text-sm text-red-600">{{ rangeError }}</p>
	</div>
</template>
