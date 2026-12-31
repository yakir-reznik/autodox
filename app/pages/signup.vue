<script setup lang="ts">
	useHead({
		title: "הרשמה - Autodox",
	});

	const name = ref("");
	const email = ref("");
	const password = ref("");
	const error = ref("");
	const loading = ref(false);
	const { fetch } = useUserSession();
	const router = useRouter();
	const route = useRoute();

	if (route.query.error === "google") {
		error.value = "הרשמה עם Google נכשלה";
	}

	async function handleSignup() {
		error.value = "";
		loading.value = true;

		try {
			const response = await $fetch("/api/auth/signup", {
				method: "POST",
				body: {
					name: name.value,
					email: email.value,
					password: password.value,
				},
			});

			if (response.success) {
				await fetch();
				await router.push("/manage");
			}
		} catch (e: any) {
			error.value = e.data?.statusMessage || "ההרשמה נכשלה";
		} finally {
			loading.value = false;
		}
	}

	const panelFeatures = [
		{ icon: "ph:magic-wand-fill", label: "ממשק גרירה ושחרור אינטואיטיבי" },
		{ icon: "ph:devices-fill", label: "מותאם לכל מכשיר" },
		{ icon: "ph:lock-fill", label: "אבטחה ופרטיות מלאה" },
	];
</script>

<template>
	<AuthShell
		subtitle="צור חשבון חדש"
		google-text="הירשם עם Google"
		divider-text="או הירשם עם אימייל"
		panel-title="התחל ליצור טפסים"
		panel-text="הצטרף לאלפי משתמשים שכבר יוצרים טפסים חכמים ומקצועיים"
		:panel-features="panelFeatures"
	>
		<form @submit.prevent="handleSignup" class="space-y-5">
			<div>
				<label for="name" class="block text-sm font-medium text-gray-700 mb-1.5">
					שם מלא
				</label>
				<BaseInput
					id="name"
					v-model="name"
					type="text"
					placeholder="ישראל ישראלי"
					:disabled="loading"
					required
				/>
			</div>

			<div>
				<label for="email" class="block text-sm font-medium text-gray-700 mb-1.5">
					אימייל
				</label>
				<BaseInput
					class="ltr"
					id="email"
					v-model="email"
					type="email"
					placeholder="your@email.com"
					:disabled="loading"
					required
				/>
			</div>

			<div>
				<label
					for="password"
					class="block text-sm font-medium text-gray-700 mb-1.5"
				>
					סיסמה
				</label>
				<BaseInput
					class="ltr"
					id="password"
					v-model="password"
					type="password"
					placeholder="לפחות 6 תווים"
					:disabled="loading"
					required
					minlength="6"
				/>
			</div>

			<div
				v-if="error"
				class="rounded-xl bg-red-50 border border-red-100 p-3 text-sm text-red-600"
			>
				{{ error }}
			</div>

			<BaseButton
				type="submit"
				variant="primary"
				class="w-full py-3! rounded-xl!"
				:disabled="loading"
			>
				{{ loading ? "נרשם..." : "צור חשבון" }}
			</BaseButton>
		</form>

		<p class="mt-8 text-center text-sm text-gray-500">
			כבר יש לך חשבון?
			<NuxtLink
				to="/login"
				class="font-semibold text-blue-600 hover:text-blue-500 mr-1"
			>
				התחבר
			</NuxtLink>
		</p>
	</AuthShell>
</template>
