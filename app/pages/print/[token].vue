<script setup lang="ts">
	import type { BuilderElement } from "~/types/form-builder";
	import type { SubmissionTimelineEvent } from "~/types/submission-timeline";

	const route = useRoute();
	const token = computed(() => String(route.params.token));

	definePageMeta({
		layout: "print",
	});

	// Validate token
	if (!token.value) {
		throw createError({
			statusCode: 400,
			message: "Submission token is required",
		});
	}

	// Fetch submission data with form, elements, and timeline
	// Note: During SSR, useFetch automatically forwards request headers including X-Puppeteer-Secret
	const { data: response, error } = await useFetch<{
		data: {
			submission: any;
			form: any;
			elements: any[];
			submissionTimeline: SubmissionTimelineEvent[];
		};
	}>(`/api/submissions/${token.value}/details`, {
		query: {
			include: "form,elements,submissionTimeline",
		},
	});

	if (error.value || !response.value) {
		throw createError({
			statusCode: error.value?.statusCode || 500,
			message: error.value?.message || "Failed to load submission data",
		});
	}

	const apiData = response.value.data;
	const submission = apiData.submission;
	const form = apiData.form;
	const elements = apiData.elements;
	const submissionTimeline = apiData.submissionTimeline;

	// Validate required data
	if (!submission || !form || !elements || !submissionTimeline) {
		throw createError({
			statusCode: 500,
			message: "Incomplete submission data",
		});
	}

	// Transform elements to BuilderElement format
	const transformedElements = computed<BuilderElement[]>(() => {
		return elements
			.map((element: any) => ({
				id: element.id,
				clientId: `el_${element.id}`,
				type: element.type,
				position: parseFloat(element.position),
				parentId: element.parentId ? `el_${element.parentId}` : null,
				name: element.name,
				config: element.config,
				isRequired: element.isRequired,
			}))
			.sort((a: BuilderElement, b: BuilderElement) => a.position - b.position);
	});

	// Names are unique per scope: the root (null) or a single repeater.
	// Maps names of all nested fields, without entering repeaters inside the scope.
	function getScopeNameMap(parentId: string | null): Record<string, string> {
		const map: Record<string, string> = {};
		for (const element of transformedElements.value) {
			if (element.parentId !== parentId) continue;
			if (element.name) map[element.name] = element.clientId;
			if (element.type !== "repeater") {
				Object.assign(map, getScopeNameMap(element.clientId));
			}
		}
		return map;
	}

	const nameToClientIdMap = computed(() => getScopeNameMap(null));

	// Transform values from field names to clientIds
	const transformedValues = computed<Record<string, any>>(() => {
		// Merge prefillData and submissionData (submissionData takes precedence)
		const mergedData = {
			...(submission.prefillData || {}),
			...(submission.submissionData || {}),
		};

		const result: Record<string, any> = {};

		// Transform each key-value pair
		for (const [key, value] of Object.entries(mergedData)) {
			const clientId = nameToClientIdMap.value[key];

			if (clientId) {
				// Find the element to check if it's a repeater
				const element = transformedElements.value.find((el) => el.clientId === clientId);

				if (element && element.type === "repeater" && Array.isArray(value)) {
					const childNameMap = getScopeNameMap(clientId);

					result[clientId] = value.map((item: any) => {
						if (typeof item === "object" && item !== null) {
							const transformedItem: Record<string, any> = {};

							for (const [itemKey, itemValue] of Object.entries(item)) {
								const childClientId = childNameMap[itemKey];
								if (childClientId) {
									transformedItem[childClientId] = itemValue;
								} else {
									transformedItem[itemKey] = itemValue;
								}
							}

							return transformedItem;
						}
						return item;
					});
				} else {
					// Regular element, just map the value
					result[clientId] = value;
				}
			}
		}

		return result;
	});

	// Theme CSS loads via server redirect — same as fill view
	useHead(() => ({
		title: `${form.title} - Print View`,
		link: [
			{
				rel: "stylesheet",
				href: "/assets/css/themes/form-fill-base.css",
			},
			{
				rel: "stylesheet",
				href: `/api/forms/${form.id}/theme.css`,
			},
		],
	}));
</script>

<template>
	<div dir="rtl" class="print-page-wrapper">
		<FormPrint
			:form="form"
			:elements="transformedElements"
			:values="transformedValues"
			:prefill-data="submission.prefillData || {}"
			:submission-timeline="submissionTimeline"
		/>
	</div>
</template>

<style scoped>
	.print-page-wrapper {
		min-height: 100vh;
		background: var(--background);
		padding: 2rem;
	}

	/* Print-specific styles */
	@media print {
		.print-page-wrapper {
			min-height: 0;
			background: white;
		}

		/* Hide scrollbars */
		::-webkit-scrollbar {
			display: none;
		}

		body {
			-ms-overflow-style: none;
			scrollbar-width: none;
		}

		/* Adjust page margins */
		@page {
			margin: 1.5cm;
		}
	}
</style>
