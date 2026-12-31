<script setup lang="ts">
	useHead({
		title: "Login - Autodox",
	});

	const email = ref("");
	const password = ref("");
	const showPassword = ref(false);
	const error = ref("");
	const loading = ref(false);
	const { fetch } = useUserSession();
	const router = useRouter();
	const route = useRoute();

	if (route.query.error === "google") {
		error.value = "התחברות עם Google נכשלה";
	}

	async function handleLogin() {
		error.value = "";
		loading.value = true;

		try {
			const response = await $fetch("/api/auth/login", {
				method: "POST",
				body: {
					email: email.value,
					password: password.value,
				},
			});

			if (response.success) {
				await fetch();
				await router.push("/manage");
			}
		} catch (e: any) {
			error.value = e.data?.statusMessage || "שם משתמש או סיסמא שגויים";
		} finally {
			loading.value = false;
		}
	}

	const panelFeatures = [
		{ icon: "ph:lightning-fill", label: "יצירת טפסים מהירה ופשוטה" },
		{ icon: "ph:share-network-fill", label: "שיתוף בקליק אחד" },
		{ icon: "ph:chart-bar-fill", label: "צפייה ומעקב אחר תשובות" },
	];
</script>

<template>
	<AuthShell
		subtitle="התחבר לחשבון שלך"
		google-text="התחבר עם Google"
		divider-text="או התחבר עם אימייל"
		panel-title="ברוכים הבאים!"
		panel-text="צור טפסים דינמיים בקלות ונהל את המידע שלך במקום אחד"
		:panel-features="panelFeatures"
	>
		<form @submit.prevent="handleLogin" class="space-y-5">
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
				<div class="relative">
					<input
						id="password"
						v-model="password"
						:type="showPassword ? 'text' : 'password'"
						placeholder="••••••••"
						:disabled="loading"
						class="ltr w-full rounded-lg border border-gray-300 px-3 py-2 pr-10 text-sm transition-colors hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400"
						required
					>
					<button
						type="button"
						class="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-gray-400 transition-colors hover:text-gray-600 disabled:cursor-not-allowed disabled:text-gray-300"
						:aria-label="showPassword ? 'הסתר סיסמה' : 'הצג סיסמה'"
						:title="showPassword ? 'הסתר סיסמה' : 'הצג סיסמה'"
						:disabled="loading"
						@click="showPassword = !showPassword"
					>
						<Icon
							:name="showPassword ? 'heroicons:eye-slash' : 'heroicons:eye'"
							class="h-5 w-5"
						/>
					</button>
				</div>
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
				{{ loading ? "מתחבר..." : "התחבר" }}
			</BaseButton>
		</form>

		<p class="mt-8 text-center text-sm text-gray-500">
			אין לך חשבון?
			<NuxtLink
				to="/signup"
				class="font-semibold text-blue-600 hover:text-blue-500 mr-1"
			>
				הירשם עכשיו
			</NuxtLink>
		</p>
	</AuthShell>
</template>
