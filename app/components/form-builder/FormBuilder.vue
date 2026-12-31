<template>
	<!-- Loading state -->
	<div v-if="isLoading" class="flex min-h-screen items-center justify-center bg-gray-100">
		<div class="text-center">
			<Icon name="svg-spinners:ring-resize" class="mx-auto h-8 w-8 text-blue-500" />
			<p class="mt-4 text-gray-600">טוען טופס...</p>
		</div>
	</div>

	<!-- Error state -->
	<div v-else-if="loadError" class="flex min-h-screen items-center justify-center bg-gray-100">
		<div class="max-w-md rounded-lg bg-white p-6 text-center shadow-lg">
			<Icon name="heroicons:exclamation-circle" class="mx-auto h-12 w-12 text-red-500" />
			<h2 class="mt-4 text-lg font-semibold text-gray-900">Failed to load form</h2>
			<p class="mt-2 text-sm text-gray-600">{{ loadError }}</p>
			<BaseButton class="mt-4" @click="$router.push('/manage')"> Back to forms </BaseButton>
		</div>
	</div>

	<!-- Main builder -->
	<div v-else class="flex h-[calc(100vh-56px)] flex-col bg-gray-100">
		<!-- Header -->
		<FormBuilderFormHeader
			v-model:title="state.title"
			v-model:description="state.description"
			:save-status="status"
			:last-saved-at="state.lastSavedAt"
			:is-dirty="state.isDirty"
			:form-id="state.formId ?? undefined"
			:can-undo="canUndo"
			:can-redo="canRedo"
			:permissions="state.permissions"
			@save="handleForceSave"
			@undo="undo"
			@redo="redo"
			@update:status="state.status = $event"
			@update:theme="state.theme = $event"
		/>

		<!-- Main content -->
		<div class="flex flex-1 overflow-hidden max-h-[calc(100vh-90px)]">
			<!-- Property Panel (Left in RTL) -->
			<aside class="w-80 shrink-0 overflow-y-auto border-e border-gray-200 bg-white">
				<FormBuilderPropertyPanel
					v-if="selectedElement"
					:element="selectedElement"
					:all-elements="state.elements"
					:conflicts="selectedElementConflicts"
					@update="handlePropertyUpdate"
					@close="selectElement(null)"
					@edit-conditions="handleEditConditionsFromPanel"
					@select-field="selectElement"
				/>
				<div v-else class="flex h-full items-center justify-center p-6 text-center">
					<div class="text-gray-400">
						<Icon name="heroicons:cursor-arrow-rays" class="mx-auto h-12 w-12 mb-3" />
						<p class="text-sm font-medium">לא נבחר אלמנט</p>
						<p class="text-xs mt-2">
							לחץ על אלמנט בטופס<br />כדי לערוך את המאפיינים שלו
						</p>
					</div>
				</div>
			</aside>

			<!-- Canvas (Center) -->
			<main
				ref="canvasRef"
				class="flex-1 overflow-y-auto p-6"
				@click.self="handleCanvasClick"
			>
				<FormBuilderFormCanvas
					:elements="rootElements"
					:selected-id="state.selectedElementId"
					:get-children="getChildElements"
					@select="selectElement"
					@delete="removeElement"
					@duplicate="duplicateElement"
					@reorder="handleReorder"
					@drop="handleElementDrop"
					@update="handleElementUpdate"
					@edit-conditions="handleEditConditions"
				/>
			</main>

			<!-- Element Palette (Right in RTL) -->
			<aside class="w-64 shrink-0 overflow-y-auto border-s border-gray-200 bg-white">
				<FormBuilderElementPalette @add="handleAddElement" />
			</aside>
		</div>

		<!-- Condition logic modal -->
		<FormBuilderConditionModal
			v-if="conditionModalElement"
			:model-value="!!conditionModalElement"
			:element="conditionModalElement"
			:all-elements="state.elements"
			@update:model-value="conditionModalElementId = $event ? conditionModalElementId : null"
			@update:conditions="handleConditionUpdate"
		/>

		<FormBuilderUnsavedChangesModal
			:model-value="showLeaveModal"
			@confirm="answerLeave(true)"
			@update:model-value="answerLeave(false)"
		/>
	</div>
</template>

<script setup lang="ts">
	import type { BuilderElement, ElementType } from "~/types/form-builder";
	import { getDefaultConfig } from "~/composables/useElementDefaults";

	interface Props {
		formId?: number;
	}

	const props = defineProps<Props>();

	const {
		state,
		revision,
		selectedElement,
		rootElements,
		getChildElements,
		addElement,
		removeElement,
		updateElement,
		selectElement,
		duplicateElement,
		reorderElements,
		loadForm,
		save,
		canUndo,
		canRedo,
		undo,
		redo,
		duplicateClientIds,
		hasDuplicates,
		conflictsFor,
	} = useFormBuilder();

	const toasts = useToasts();

	provide("duplicateClientIds", duplicateClientIds);

	const selectedElementConflicts = computed(() =>
		selectedElement.value ? conflictsFor(selectedElement.value.clientId) : [],
	);

	// Setup keyboard shortcuts for undo/redo
	useKeyboardShortcuts(undo, redo);

	const { status, triggerSave, forceSave } = useAutoSave({
		debounceMs: 10000,
		onSave: save,
		onError: (error) => {
			if (error.name === "DuplicateFieldNamesError") {
				// Auto-save attempts stay silent — the inline error and canvas badge are the
				// in-context signals. Manual save toasts via `handleForceSave` below.
				return;
			}
			console.error("Auto-save failed:", error);
		},
	});

	async function handleForceSave() {
		try {
			await forceSave();
		} catch (error) {
			if ((error as Error).name === "DuplicateFieldNamesError") {
				toasts.add({
					theme: "error",
					title: "לא ניתן לשמור",
					subtitle: "ישנם שדות עם שמות כפולים באותה רמה. תקנו אותם ונסו שוב.",
				});
				return;
			}
			throw error;
		}
	}

	// Every edit restarts the auto-save timer (skip when duplicates would block save anyway)
	watch(revision, () => {
		if (!hasDuplicates.value) {
			triggerSave();
		}
	});

	// Re-trigger auto-save once duplicates are resolved on a dirty form
	watch(hasDuplicates, (now) => {
		if (!now && state.isDirty) {
			triggerSave();
		}
	});

	// Save pending changes before leaving; if that fails, let the user decide
	const showLeaveModal = ref(false);
	let resolveLeave: ((shouldLeave: boolean) => void) | null = null;

	function askToLeave() {
		answerLeave(false);
		showLeaveModal.value = true;
		return new Promise<boolean>((resolve) => {
			resolveLeave = resolve;
		});
	}

	function answerLeave(shouldLeave: boolean) {
		showLeaveModal.value = false;
		resolveLeave?.(shouldLeave);
		resolveLeave = null;
	}

	onBeforeRouteLeave(async () => {
		try {
			while (state.isDirty) {
				await forceSave();
			}
			return true;
		} catch {
			return askToLeave();
		}
	});

	function warnBeforeUnload(event: BeforeUnloadEvent) {
		if (state.isDirty) event.preventDefault();
	}

	onMounted(() => window.addEventListener("beforeunload", warnBeforeUnload));
	onUnmounted(() => window.removeEventListener("beforeunload", warnBeforeUnload));

	// Error state
	const loadError = ref<string | null>(null);
	const isLoading = ref(false);

	// Load form on mount
	onMounted(async () => {
		if (props.formId) {
			isLoading.value = true;
			try {
				await loadForm(props.formId);
			} catch (error) {
				console.error("Failed to load form:", error);
				loadError.value = error instanceof Error ? error.message : "Failed to load form";
			} finally {
				isLoading.value = false;
			}
		}
	});

	// Handle adding element from palette
	function handleAddElement(type: ElementType) {
		const config = getDefaultConfig(type);
		addElement(type, config);
	}

	// Handle element drop from palette
	function handleElementDrop(
		type: ElementType,
		position: number,
		parentId: string | null = null,
	) {
		const config = getDefaultConfig(type);
		addElement(type, config, parentId, position);
	}

	// Handle element reorder in canvas
	function handleReorder(elements: BuilderElement[], parentId: string | null = null) {
		reorderElements(elements, parentId);
	}

	// Handle property update
	function handlePropertyUpdate(updates: Partial<BuilderElement>) {
		if (selectedElement.value) {
			updateElement(selectedElement.value.clientId, updates);
		}
	}

	// Handle element update from canvas (e.g., drag-and-drop upload)
	function handleElementUpdate(clientId: string, updates: Partial<BuilderElement>) {
		updateElement(clientId, updates);
		// Select the element to show its properties in the panel
		selectElement(clientId);
	}

	// Deselect when clicking on empty canvas
	function handleCanvasClick() {
		selectElement(null);
	}

	// Condition modal state
	const conditionModalElementId = ref<string | null>(null);
	const conditionModalElement = computed(() =>
		conditionModalElementId.value
			? (state.elements.find((el) => el.clientId === conditionModalElementId.value) ?? null)
			: null,
	);

	function handleEditConditions(clientId: string) {
		conditionModalElementId.value = clientId;
	}

	function handleEditConditionsFromPanel() {
		if (selectedElement.value) {
			conditionModalElementId.value = selectedElement.value.clientId;
		}
	}

	function handleConditionUpdate(conditions: BuilderElement["conditions"]) {
		if (conditionModalElementId.value) {
			updateElement(conditionModalElementId.value, { conditions });
		}
	}

	// Auto-scroll canvas when dragging near viewport edges
	const canvasRef = ref<HTMLElement | null>(null);
	useEdgeScroll(canvasRef);
</script>
