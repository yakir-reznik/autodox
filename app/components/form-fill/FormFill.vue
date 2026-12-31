<script setup lang="ts">
import type {
  FormWithElements,
  BuilderElement,
  ElementType,
  ConditionGroup,
} from "~/types/form-builder";
import {
  isFieldElement,
  isSubmittableElement,
} from "~/composables/useElementDefaults";
import {
  hasInterpolationTokens,
  getReferencedTokens,
  interpolateRawValues,
} from "~/utils/interpolate";
import FormField from "./FormField.vue";

interface Props {
  formId: number;
  token?: string | null;
}

const props = defineProps<Props>();

// Type for password-protected or token-required response
type FormResponse =
  | (FormWithElements & {
      prefillData?: Record<string, any> | null;
      submissionStatus?: string | null;
      isLocked?: boolean;
      hasPassword?: boolean;
      requiresPassword?: false;
      requiresToken?: false;
    })
  | {
      id: number;
      title: string;
      hasPassword: true;
      requiresPassword: true;
    }
  | {
      id: number;
      title: string;
      description?: string | null;
      requiresToken: true;
    };

// Fetch form data (include token if present)
const {
  data: form,
  pending,
  error,
  refresh: refreshForm,
} = await useFetch<FormResponse>(`/api/forms/${props.formId}`, {
  query: {
    fill: true,
    ...(props.token && { token: props.token }),
  },
});

// Check if password is required
const requiresPassword = computed(() => {
  return (
    form.value &&
    "requiresPassword" in form.value &&
    form.value.requiresPassword === true
  );
});

// Check if token is required (form doesn't allow public submissions)
const requiresToken = computed(() => {
  return (
    form.value &&
    "requiresToken" in form.value &&
    form.value.requiresToken === true
  );
});

// Handle password verification
async function handlePasswordVerified() {
  await refreshForm();
  await trackFormStart();
}

const isAlreadyLocked = computed(
  () => !!form.value && "isLocked" in form.value && !!form.value.isLocked,
);
const isArchived = computed(
  () => !!form.value && "isArchived" in form.value && !!form.value.isArchived,
);

// Track form entrance and mark the submission as started
async function trackFormStart() {
  if (!form.value || error.value) return;
  if (requiresPassword.value || requiresToken.value) return;
  if (isAlreadyLocked.value || isArchived.value) return;

  try {
    await $fetch(`/api/forms/${props.formId}/entrances`, {
      method: "POST",
      body: {
        sessionToken: props.token,
      },
    });
  } catch (err) {
    // Silently fail - entrance tracking shouldn't block form usage
    console.error("Failed to track form entrance:", err);
  }

  if (props.token) {
    try {
      await $fetch(`/api/submissions/${props.token}/start`, {
        method: "POST",
      });
    } catch (err) {
      console.error("Failed to mark submission as started:", err);
    }
  }
}

onMounted(trackFormStart);

const errorContent = computed(() => {
  switch (error.value?.statusCode) {
    case 410:
      return {
        title: "תוקף הקישור פג",
        message: "הקישור לטופס אינו בתוקף עוד. יש לפנות לשולח הטופס לקבלת קישור חדש.",
      };
    case 400:
    case 404:
      return {
        title: "הטופס לא נמצא",
        message: "הטופס שאתה מחפש אינו קיים או הוסר.",
      };
    default:
      return {
        title: "שגיאה בטעינת הטופס",
        message: "לא הצלחנו לטעון את הטופס. אנא נסה שוב מאוחר יותר.",
      };
  }
});

// Check if form is published (only check if we have the full form response)
const isPublished = computed(() => {
  if (!form.value || requiresPassword.value || requiresToken.value) return true; // Assume published until we know
  return "status" in form.value && form.value.status === "published";
});

// Form data storage (keyed by element id)
const formData = reactive<Record<string, any>>({});

// Validation errors (keyed by element id)
const errors = reactive<Record<string, string>>({});

// Submission state
const isSubmitting = ref(false);
const isSubmitted = ref(false);
const submittedToken = ref<string | null>(null);
const canDownloadPdf = ref(false);

// Convert server elements to client format with hierarchy
const allElements = computed((): BuilderElement[] => {
  if (!form.value || requiresPassword.value || requiresToken.value) return [];
  if (!("elements" in form.value)) return [];

  return form.value.elements
    .filter((el) => !el.isDeleted)
    .map((el) => {
      const { _conditions, ...config } = el.config as any;
      let conditions: ConditionGroup | null = null;
      if (_conditions) {
        conditions = {
          ..._conditions,
          rules: (_conditions.rules || []).map((rule: any) => ({
            ...rule,
            sourceFieldId: `el_${rule.sourceFieldId}`,
          })),
        };
      }

      return {
        id: el.id,
        clientId: `el_${el.id}`,
        type: el.type as ElementType,
        position: parseFloat(el.position),
        parentId: el.parentId ? `el_${el.parentId}` : null,
        name: el.name,
        config,
        isRequired: el.isRequired,
        conditions,
      };
    })
    .sort((a, b) => a.position - b.position);
});

provide("formElements", allElements);
provide("rootFormData", formData);

const prefillData = computed(() => {
  if (!form.value || !("prefillData" in form.value)) return {};
  return form.value.prefillData || {};
});
provide("prefillData", prefillData);

// Apply prefill data, mapping field names to clientIds
const prefilledIds = new Set<string>();
function applyPrefill() {
  const rootElements = getScopeElements(null);

  for (const [fieldName, value] of Object.entries(prefillData.value)) {
    const element = rootElements.find((el) => el.name === fieldName);
    if (!element) continue;

    if (element.type === "repeater" && Array.isArray(value)) {
      const children = getScopeElements(element.clientId);
      formData[element.clientId] = value.map((item) => {
        const transformedItem: Record<string, any> = {};
        for (const [childName, childValue] of Object.entries(item ?? {})) {
          const child = children.find((c) => c.name === childName);
          if (child) transformedItem[child.clientId] = childValue;
        }
        return transformedItem;
      });
    } else if (
      value !== null &&
      value !== undefined &&
      value !== "" &&
      !(Array.isArray(value) && !value.length)
    ) {
      formData[element.clientId] = value;
      prefilledIds.add(element.clientId);
    }
  }
}

// Apply default values for elements that don't have prefill data
function applyDefaults() {
  for (const element of allElements.value) {
    if (formData[element.clientId] !== undefined) continue;
    const dv = (element.config as any)?.defaultValue;
    if (dv === undefined || dv === null || dv === "") continue;

    const type = element.type;
    if (["date", "datetime", "time"].includes(type)) {
      const resolved = resolveDateTimeDefault(
        dv,
        type as "date" | "datetime" | "time",
      );
      if (resolved) formData[element.clientId] = resolved;
    } else if (type === "number") {
      formData[element.clientId] = Number(dv);
    } else if (type === "checkbox") {
      if (dv === true) formData[element.clientId] = true;
    } else if (type === "checkboxes") {
      try {
        const arr = JSON.parse(dv) as string[];
        if (arr.length) formData[element.clientId] = arr;
      } catch {}
    } else if (
      ["dropdown", "radio", "text", "email", "phone", "textarea"].includes(type)
    ) {
      if (
        typeof dv === "string" &&
        hasInterpolationTokens(dv) &&
        ["text", "email", "phone", "textarea"].includes(type)
      ) {
        // handled by the live interpolation watchEffect below
        continue;
      }
      formData[element.clientId] = dv;
    }
  }
}

watch(
  allElements,
  (elements) => {
    if (!elements.length) return;
    applyPrefill();
    applyDefaults();
  },
  { immediate: true },
);

const LIVE_INTERPOLATION_TYPES = ["text", "email", "phone", "textarea"];
const lastLiveDefaults: Record<string, string> = {};
watchEffect(() => {
  for (const element of allElements.value) {
    if (!LIVE_INTERPOLATION_TYPES.includes(element.type)) continue;
    const dv = (element.config as any)?.defaultValue;
    if (typeof dv !== "string" || !hasInterpolationTokens(dv)) continue;
    if (element.name && getReferencedTokens(dv).includes(element.name))
      continue;

    // Keep values that were prefilled or edited by the user
    const { clientId } = element;
    const current = formData[clientId];
    if (prefilledIds.has(clientId)) continue;
    if (current !== undefined && current !== lastLiveDefaults[clientId])
      continue;

    const resolved = interpolateRawValues(
      dv,
      allElements.value,
      formData,
      prefillData.value,
    );
    lastLiveDefaults[clientId] = resolved;
    formData[clientId] = resolved;
  }
});

// Condition evaluator
const { isVisible, isRequiredByCondition } = useConditionEvaluator(
  allElements,
  formData,
);

// Get visible root elements (no parent, passes visibility check)
const visibleRootElements = computed(() => {
  return allElements.value.filter(
    (el) => !el.parentId && isVisible(el.clientId),
  );
});

// Get children of a parent element
function getChildElements(parentClientId: string | null): BuilderElement[] {
  return allElements.value
    .filter((el) => el.parentId === parentClientId)
    .sort((a, b) => a.position - b.position);
}

// All nested elements of the root (null) or a repeater, without entering inner repeaters.
// Field names are unique only within such a scope.
function getScopeElements(parentClientId: string | null): BuilderElement[] {
  return getChildElements(parentClientId).flatMap((child) =>
    child.type === "repeater"
      ? [child]
      : [child, ...getScopeElements(child.clientId)],
  );
}

// Get visible children of a parent element
function getVisibleChildElements(parentClientId: string): BuilderElement[] {
  return allElements.value
    .filter((el) => el.parentId === parentClientId && isVisible(el.clientId))
    .sort((a, b) => a.position - b.position);
}

// Update form data for an element
function updateFormData(clientId: string, value: any) {
  formData[clientId] = value;
  // Clear error when value changes
  if (errors[clientId]) {
    delete errors[clientId];
  }
}

function isEmptyValue(value: any): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

// An invalid pattern set in the builder is treated as no pattern
function matchesPattern(value: string, pattern: string): boolean {
  try {
    return new RegExp(pattern).test(value);
  } catch {
    return true;
  }
}

// Validate a single field with a given value
function validateFieldValue(
  element: BuilderElement,
  value: any,
  errorKey: string,
  conditionRequired = false,
): boolean {
  if (!isFieldElement(element.type)) return true;

  const config = element.config as {
    label?: string;
    validation?: {
      required?: boolean;
      minLength?: number;
      maxLength?: number;
      min?: number;
      max?: number;
      pattern?: string;
      customMessage?: string;
    };
  };

  // Required validation
  if (element.isRequired || config.validation?.required || conditionRequired) {
    const isUnchecked = element.type === "checkbox" && value === false;
    if (isEmptyValue(value) || isUnchecked) {
      errors[errorKey] =
        config.validation?.customMessage || "חסר ערך בשדה חובה";
      return false;
    }
  }

  // Skip further validation if empty and not required
  if (isEmptyValue(value)) {
    delete errors[errorKey];
    return true;
  }

  // MinLength validation
  if (
    config.validation?.minLength &&
    typeof value === "string" &&
    value.length < config.validation.minLength
  ) {
    errors[errorKey] = `נדרשים לפחות ${config.validation.minLength} תווים`;
    return false;
  }

  // MaxLength validation
  if (
    config.validation?.maxLength &&
    typeof value === "string" &&
    value.length > config.validation.maxLength
  ) {
    errors[errorKey] = `מותרים עד ${config.validation.maxLength} תווים`;
    return false;
  }

  // Min validation (for numbers)
  if (
    config.validation?.min !== undefined &&
    typeof value === "number" &&
    value < config.validation.min
  ) {
    errors[errorKey] = `הערך המינימלי הוא ${config.validation.min}`;
    return false;
  }

  // Max validation (for numbers)
  if (
    config.validation?.max !== undefined &&
    typeof value === "number" &&
    value > config.validation.max
  ) {
    errors[errorKey] = `הערך המקסימלי הוא ${config.validation.max}`;
    return false;
  }

  // Pattern validation
  if (
    config.validation?.pattern &&
    typeof value === "string" &&
    !matchesPattern(value, config.validation.pattern)
  ) {
    errors[errorKey] = config.validation.customMessage || "ערך לא תקין";
    return false;
  }

  delete errors[errorKey];
  return true;
}

// Validate a single field (wrapper for root-level fields)
function validateField(clientId: string): boolean {
  const element = allElements.value.find((el) => el.clientId === clientId);
  if (!element) return true;
  return validateFieldValue(
    element,
    formData[clientId],
    clientId,
    isRequiredByCondition(clientId),
  );
}

function validateChildElements(
  parentClientId: string,
  data: Record<string, any>,
  errorKeyPrefix = "",
): boolean {
  const children = getChildElements(parentClientId);
  let isValid = true;

  for (const child of children) {
    if (!isVisible(child.clientId)) continue;

    if (child.type === "repeater") {
      if (
        !validateRepeaterItems(
          child.clientId,
          data[child.clientId],
          `${errorKeyPrefix}${child.clientId}`,
        )
      ) {
        isValid = false;
      }
    } else if (isFieldElement(child.type)) {
      const errorKey = `${errorKeyPrefix}${child.clientId}`;
      if (
        !validateFieldValue(
          child,
          data[child.clientId],
          errorKey,
          isRequiredByCondition(child.clientId),
        )
      ) {
        isValid = false;
      }
    } else if (child.type === "section" || child.type === "grid") {
      if (!validateChildElements(child.clientId, data, errorKeyPrefix)) {
        isValid = false;
      }
    }
  }

  return isValid;
}

function validateRepeaterItems(
  repeaterClientId: string,
  repeaterItems: unknown,
  errorKeyBase = repeaterClientId,
): boolean {
  if (!Array.isArray(repeaterItems) || repeaterItems.length === 0) return true;

  let isValid = true;

  for (let itemIndex = 0; itemIndex < repeaterItems.length; itemIndex++) {
    const item = repeaterItems[itemIndex] as Record<string, any>;
    if (
      !validateChildElements(
        repeaterClientId,
        item,
        `${errorKeyBase}[${itemIndex}].`,
      )
    ) {
      isValid = false;
    }
  }

  return isValid;
}

// Validate repeater children
function validateRepeater(repeaterClientId: string): boolean {
  const repeaterItems = formData[repeaterClientId];
  if (!repeaterItems || repeaterItems.length === 0) return true;

  return validateRepeaterItems(repeaterClientId, repeaterItems);
}

function validateSection(sectionClientId: string): boolean {
  return validateChildElements(sectionClientId, formData);
}

// Validate all fields
function validateAll(): boolean {
  let isValid = true;

  for (const element of allElements.value) {
    // Skip elements with a parent - they're validated by their parent container
    if (element.parentId) continue;

    // Skip hidden elements and clear any stale errors
    if (!isVisible(element.clientId)) {
      delete errors[element.clientId];
      continue;
    }

    if (element.type === "repeater") {
      if (!validateRepeater(element.clientId)) {
        isValid = false;
      }
    } else if (isFieldElement(element.type)) {
      if (!validateField(element.clientId)) {
        isValid = false;
      }
    } else if (element.type === "section" || element.type === "grid") {
      if (!validateSection(element.clientId)) {
        isValid = false;
      }
    }
  }

  return isValid;
}

// Computed property for error summaries
const errorSummaries = computed(() => {
  const summaries: Array<{ errorKey: string; label: string; message: string }> =
    [];

  for (const [errorKey, message] of Object.entries(errors)) {
    // Parse error key to find the element
    // Format can be: "el_123" (root field) or "el_5[0].el_6" (repeater item)
    let element: BuilderElement | undefined;
    let label = "";

    if (errorKey.includes("[")) {
      // Repeater item error: el_5[0].el_6
      const match = errorKey.match(/^(el_\d+)\[(\d+)\]\.(el_\d+)$/);
      if (match) {
        const [, repeaterClientId, itemIndex, fieldClientId] = match;
        const repeater = allElements.value.find(
          (el) => el.clientId === repeaterClientId,
        );
        const field = allElements.value.find(
          (el) => el.clientId === fieldClientId,
        );
        const fieldLabel =
          (field?.config as { label?: string })?.label ||
          field?.name ||
          fieldClientId;
        const repeaterLabel =
          (repeater?.config as { label?: string })?.label ||
          repeater?.name ||
          repeaterClientId;
        label = `${repeaterLabel} (שורה ${Number(itemIndex) + 1}) - ${fieldLabel}`;
        element = field;
      }
    } else {
      // Root field error: el_123
      element = allElements.value.find((el) => el.clientId === errorKey);
      label =
        (element?.config as { label?: string })?.label ||
        element?.name ||
        errorKey;
    }

    summaries.push({ errorKey, label, message });
  }

  return summaries;
});

// Scroll to a specific error field
function scrollToError(errorKey: string) {
  if (!errorKey) return;

  // For repeater errors (el_5[0].el_6), we need to extract the repeater clientId
  let targetFieldId = errorKey;
  if (errorKey.includes("[")) {
    const match = errorKey.match(/^(el_\d+)\[/);
    if (match?.[1]) {
      targetFieldId = match[1]; // Scroll to the repeater container
    }
  }

  // Find the field element by data attribute
  const fieldElement = document.querySelector(
    `[data-field-id="${targetFieldId}"]`,
  );
  if (fieldElement) {
    fieldElement.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// Scroll to first error field
function scrollToFirstError() {
  const firstErrorKey = Object.keys(errors)[0];
  if (firstErrorKey) {
    scrollToError(firstErrorKey);
  }
}

// Submit handler
async function handleSubmit() {
  if (!validateAll()) {
    // Scroll to first error field after DOM updates
    nextTick(() => {
      scrollToFirstError();
    });
    return;
  }

  isSubmitting.value = true;

  try {
    // Convert formData to use element names instead of clientIds
    const submissionData: Record<string, any> = {};
    Object.entries(formData).forEach(([clientId, value]) => {
      const element = allElements.value.find((el) => el.clientId === clientId);
      if (
        element &&
        isSubmittableElement(element.type) &&
        isVisible(element.clientId)
      ) {
        // Use element name if set, otherwise fall back to clientId
        const key = element.name || clientId;

        // For repeaters, transform nested data to use field names
        if (element.type === "repeater" && Array.isArray(value)) {
          const children = getScopeElements(clientId);
          const transformedItems = value.map((item: Record<string, any>) => {
            const transformedItem: Record<string, any> = {};
            Object.entries(item).forEach(([childClientId, childValue]) => {
              const childElement = children.find(
                (c) => c.clientId === childClientId,
              );
              const childKey = childElement?.name || childClientId;
              transformedItem[childKey] = childValue;
            });
            return transformedItem;
          });
          submissionData[key] = transformedItems;
        } else {
          submissionData[key] = value;
        }
      }
    });

    // Use unified endpoint - pass token if available
    const response = await $fetch<{
      success: boolean;
      token?: string;
      allowPdfDownload?: boolean;
    }>(`/api/forms/${props.formId}/submit`, {
      method: "POST",
      body: { submissionData, token: props.token },
    });

    submittedToken.value = response.token ?? props.token ?? null;
    canDownloadPdf.value =
      !!response.allowPdfDownload && !!submittedToken.value;
    isSubmitted.value = true;
  } catch (error: any) {
    console.error("Submission error:", error);
    // Handle 403 for "requires link" error
    if (error?.statusCode === 403) {
      alert(error?.data?.message || "טופס זה דורש קישור אישי לשליחה");
    } else {
      alert(error?.data?.message || "שליחת הטופס נכשלה. אנא נסה שוב.");
    }
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <div
    class="form-fill-container min-h-screen bg-background font-sans p-4 lg:p-6 pb-20"
  >
    <!-- Loading state -->
    <div v-if="pending" class="grid place-items-center min-h-screen">
      <div class="form-fill-loading flex items-center justify-center min-h-50">
        <Icon name="svg-spinners:ring-resize" class="h-8 w-8 text-foreground" />
      </div>
    </div>

    <!-- Error state (not found, expired link, etc.) -->
    <div v-else-if="error" class="grid place-items-center min-h-screen">
      <div
        class="form-fill-error-state form-fill-card max-w-160 mx-auto bg-card rounded-lg shadow-md p-8 text-center"
      >
        <Icon
          name="heroicons:exclamation-circle"
          class="mx-auto h-12 w-12 text-destructive"
        />
        <h2
          class="form-fill-error-title text-xl font-semibold text-destructive mb-2"
        >
          {{ errorContent.title }}
        </h2>
        <p class="form-fill-error-message text-base text-muted-foreground">
          {{ errorContent.message }}
        </p>
      </div>
    </div>

    <!-- Password gate -->
    <FormFillPasswordGate
      v-else-if="requiresPassword"
      :form-id="formId"
      :form-title="form?.title ?? ''"
      :token="token"
      @verified="handlePasswordVerified"
    />

    <!-- Token gate (requires personal link) -->
    <FormFillTokenGate
      v-else-if="requiresToken"
      :form-title="form?.title ?? ''"
      :form-description="
        form && 'description' in form ? form.description : null
      "
    />

    <!-- Already locked error -->
    <div
      v-else-if="isAlreadyLocked"
      class="grid place-items-center min-h-screen"
    >
      <div
        class="form-fill-error-state form-fill-card max-w-160 mx-auto bg-card rounded-lg shadow-md p-8 text-center"
      >
        <Icon
          name="heroicons:lock-closed"
          class="mx-auto h-12 w-12 text-destructive"
        />
        <h2
          class="form-fill-error-title text-xl font-semibold text-destructive mb-2"
        >
          הטופס כבר נשלח
        </h2>
        <p class="form-fill-error-message text-base text-muted-foreground">
          טופס זה כבר נשלח וננעל. לא ניתן לבצע שינויים נוספים.
        </p>
      </div>
    </div>

    <!-- Archived error -->
    <div v-else-if="isArchived" class="grid place-items-center min-h-screen">
      <div
        class="form-fill-error-state form-fill-card max-w-160 mx-auto bg-card rounded-lg shadow-md p-8 text-center"
      >
        <Icon
          name="heroicons:archive-box"
          class="mx-auto h-12 w-12 text-muted-foreground"
        />
        <h2
          class="form-fill-error-title text-xl font-semibold text-foreground mb-2"
        >
          הגשה זו הועברה לארכיון
        </h2>
        <p class="form-fill-error-message text-base text-muted-foreground">
          הגשה זו אינה זמינה למילוי.
        </p>
      </div>
    </div>

    <!-- Not published error -->
    <div v-else-if="!isPublished" class="grid place-items-center min-h-screen">
      <div
        class="form-fill-error-state form-fill-card max-w-160 mx-auto bg-card rounded-lg shadow-md p-8 text-center"
      >
        <Icon
          name="heroicons:lock-closed"
          class="mx-auto h-12 w-12 text-muted-foreground"
        />
        <h2
          class="form-fill-error-title text-xl font-semibold text-foreground mb-2"
        >
          הטופס אינו זמין
        </h2>
        <p class="form-fill-error-message text-base text-muted-foreground">
          טופס זה אינו מקבל הגשות כרגע.
        </p>
      </div>
    </div>

    <!-- Success state -->
    <FormFillSuccess
      v-else-if="isSubmitted"
      :token="submittedToken"
      :can-download-pdf="canDownloadPdf"
    />

    <!-- Form -->
    <form
      v-else
      class="max-w-160 mx-auto lg:p-8 p-4"
      @submit.prevent="handleSubmit"
    >
      <!-- Header (hidden for now)-->
      <!-- <header class="form-fill-header mb-8 text-center">
				<h1 class="form-fill-title text-2xl font-semibold text-foreground mb-2">
					{{ form?.title }}
				</h1>
				<p
					v-if="form && 'description' in form && form.description"
					class="form-fill-description text-base text-muted-foreground"
				>
					{{ form.description }}
				</p>
			</header> -->

      <!-- Elements -->
      <div class="form-fill-elements flex flex-col gap-6">
        <TransitionGroup name="fade-scale-move">
          <FormField
            v-for="element in visibleRootElements"
            :key="element.clientId"
            :element="element"
            :get-children="getVisibleChildElements"
            :model-value="formData[element.clientId]"
            :error="errors[element.clientId]"
            :form-data="formData"
            :errors="errors"
            :condition-required="isRequiredByCondition(element.clientId)"
            :get-condition-required="isRequiredByCondition"
            @update:model-value="updateFormData(element.clientId, $event)"
            @blur="validateField(element.clientId)"
          />
        </TransitionGroup>
      </div>

      <!-- Error Summary -->
      <div
        v-if="errorSummaries.length > 0"
        class="form-fill-error-summary bg-destructive/10 border border-destructive/30 rounded-md p-4 mb-6"
      >
        <div
          class="form-fill-error-summary-header flex items-center gap-2 text-destructive font-semibold mb-2"
        >
          <Icon name="heroicons:exclamation-triangle" class="h-5 w-5" />
          <span>יש לתקן את השגיאות הבאות:</span>
        </div>
        <ul
          class="form-fill-error-summary-list list-disc ps-6 text-foreground text-sm flex flex-col gap-1"
        >
          <li
            v-for="err in errorSummaries"
            :key="err.errorKey"
            class="flex items-center gap-2 flex-wrap"
          >
            <span
              ><strong class="text-destructive">{{ err.label }}:</strong>
              {{ err.message }}</span
            >
            <button
              type="button"
              class="form-fill-error-summary-link text-xs text-primary underline hover:text-primary/80 cursor-pointer whitespace-nowrap"
              @click="scrollToError(err.errorKey)"
            >
              צפה בשדה
            </button>
          </li>
        </ul>
      </div>

      <!-- Footer -->
      <footer class="form-fill-footer mt-8">
        <button
          type="submit"
          class="form-fill-submit w-full bg-primary text-primary-foreground text-base font-medium py-2 px-6 rounded-md border-none cursor-pointer hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          :disabled="isSubmitting"
        >
          <template v-if="isSubmitting">
            <Icon name="svg-spinners:ring-resize" class="inline h-4 w-4" />
            שולח...
          </template>
          <template v-else> שלח </template>
        </button>
      </footer>
    </form>
  </div>
</template>

<style lang="css">
.fade-scale-move-enter-active,
.fade-scale-move-leave-active {
  transition:
    opacity 0.3s ease,
    scale 0.2s ease-out,
    transform 0.2s ease-out;
}

.fade-scale-move-enter-from,
.fade-scale-move-leave-to {
  opacity: 0;
  scale: 0.985;
  transform: translateY(1rem);
}
</style>
