<script setup lang="ts">
	defineProps<{
		modelValue: boolean;
	}>();

	const emit = defineEmits<{
		"update:modelValue": [value: boolean];
		confirm: [];
	}>();
</script>

<template>
	<BaseModal
		:model-value="modelValue"
		title="השינויים לא נשמרו"
		size="sm"
		@update:model-value="emit('update:modelValue', $event)"
	>
		<p class="text-sm text-gray-700">
			שמירת הטופס נכשלה. אם תצאו עכשיו, השינויים האחרונים יאבדו. לצאת בכל זאת?
		</p>

		<template #footer>
			<BaseButton variant="secondary" @click="emit('update:modelValue', false)">
				הישארות בעמוד
			</BaseButton>
			<BaseButton variant="danger" @click="emit('confirm')">יציאה ללא שמירה</BaseButton>
		</template>
	</BaseModal>
</template>
