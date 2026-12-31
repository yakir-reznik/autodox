<script setup lang="ts">
	defineProps<{
		title: string;
		text: string;
		features: { icon: string; label: string }[];
	}>();
</script>

<template>
	<div
		class="hidden lg:flex lg:w-1/2 bg-linear-to-br from-blue-600 via-blue-500 to-blue-700 relative overflow-hidden"
	>
		<!-- Background glow orbs -->
		<div
			class="absolute top-1/4 left-1/4 w-64 h-64 bg-blue-400/20 rounded-full blur-3xl animate-pulse-slow"
		></div>
		<div
			class="absolute bottom-1/4 right-1/4 w-80 h-80 bg-indigo-400/15 rounded-full blur-3xl animate-pulse-slower"
		></div>

		<!-- Floating shapes - Layer 1 (back, blurred) -->
		<div
			class="absolute top-[15%] left-[10%] w-24 h-24 bg-white/5 rounded-3xl blur-sm animate-drift-1"
		></div>
		<div
			class="absolute bottom-[20%] right-[15%] w-32 h-32 bg-cyan-300/10 rounded-full blur-sm animate-drift-2"
		></div>

		<!-- Floating shapes - Layer 2 (mid) -->
		<div
			class="absolute top-[10%] right-[20%] w-20 h-20 bg-linear-to-br from-white/20 to-white/5 rounded-2xl animate-float-rotate"
		></div>
		<div
			class="absolute top-[35%] left-[8%] w-16 h-16 bg-yellow-400/25 rounded-full animate-bounce-gentle"
		></div>
		<div
			class="absolute bottom-[25%] right-[25%] w-28 h-28 bg-white/10 rounded-full animate-drift-3"
		></div>
		<div
			class="absolute bottom-[40%] left-[20%] w-14 h-14 bg-emerald-400/20 rounded-xl animate-spin-slow"
		></div>
		<div
			class="absolute top-[50%] left-[35%] w-36 h-36 bg-white/5 rounded-3xl animate-float-diagonal"
		></div>

		<!-- Floating shapes - Layer 3 (front, sharp) -->
		<div
			class="absolute top-[8%] left-[45%] w-10 h-10 bg-pink-400/30 rounded-full animate-bounce-delayed"
		></div>
		<div
			class="absolute top-[25%] right-[8%] w-8 h-8 bg-white/25 rounded-lg animate-ping-slow"
		></div>
		<div
			class="absolute bottom-[15%] left-[40%] w-12 h-12 bg-linear-to-tr from-violet-400/25 to-fuchsia-400/25 rounded-xl animate-float-rotate-reverse"
		></div>
		<div
			class="absolute bottom-[35%] left-[5%] w-6 h-6 bg-amber-300/35 rounded-full animate-twinkle"
		></div>
		<div
			class="absolute top-[60%] right-[10%] w-10 h-10 bg-white/15 rounded-2xl animate-drift-1"
		></div>

		<!-- Decorative lines -->
		<div
			class="absolute top-[20%] right-[35%] w-px h-32 bg-linear-to-b from-transparent via-white/20 to-transparent animate-shimmer"
		></div>
		<div
			class="absolute bottom-[30%] left-[30%] w-24 h-px bg-linear-to-r from-transparent via-white/15 to-transparent animate-shimmer-delayed"
		></div>

		<!-- Content -->
		<div class="relative z-10 flex flex-col justify-center px-12 xl:px-20">
			<div class="bg-white/10 backdrop-blur-sm rounded-3xl p-8 max-w-md">
				<h2 class="text-3xl xl:text-4xl font-bold text-white mb-4">{{ title }}</h2>
				<p class="text-blue-100 text-lg">
					{{ text }}
				</p>
			</div>

			<!-- Feature highlights -->
			<div class="mt-12 space-y-4">
				<div
					v-for="feature in features"
					:key="feature.icon"
					class="flex items-center gap-3 text-white/90"
				>
					<div class="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
						<Icon :name="feature.icon" class="w-5 h-5" />
					</div>
					<span>{{ feature.label }}</span>
				</div>
			</div>
		</div>
	</div>
</template>

<style scoped>
	/* Slow pulsing glow */
	@keyframes pulse-slow {
		0%,
		100% {
			opacity: 0.6;
			transform: scale(1);
		}
		50% {
			opacity: 1;
			transform: scale(1.1);
		}
	}
	@keyframes pulse-slower {
		0%,
		100% {
			opacity: 0.5;
			transform: scale(1);
		}
		50% {
			opacity: 0.8;
			transform: scale(1.15);
		}
	}

	/* Drifting movements */
	@keyframes drift-1 {
		0%,
		100% {
			transform: translate(0, 0) rotate(0deg);
		}
		25% {
			transform: translate(20px, -30px) rotate(5deg);
		}
		50% {
			transform: translate(-10px, -50px) rotate(-3deg);
		}
		75% {
			transform: translate(-30px, -20px) rotate(3deg);
		}
	}
	@keyframes drift-2 {
		0%,
		100% {
			transform: translate(0, 0) rotate(0deg);
		}
		33% {
			transform: translate(-40px, 20px) rotate(-8deg);
		}
		66% {
			transform: translate(20px, 40px) rotate(5deg);
		}
	}
	@keyframes drift-3 {
		0%,
		100% {
			transform: translate(0, 0) scale(1);
		}
		50% {
			transform: translate(30px, -40px) scale(1.1);
		}
	}

	/* Float with rotation */
	@keyframes float-rotate {
		0% {
			transform: translateY(0) rotate(0deg);
		}
		25% {
			transform: translateY(-25px) rotate(10deg);
		}
		50% {
			transform: translateY(-10px) rotate(0deg);
		}
		75% {
			transform: translateY(-35px) rotate(-10deg);
		}
		100% {
			transform: translateY(0) rotate(0deg);
		}
	}
	@keyframes float-rotate-reverse {
		0% {
			transform: translateY(0) rotate(0deg);
		}
		25% {
			transform: translateY(-20px) rotate(-15deg);
		}
		50% {
			transform: translateY(-5px) rotate(0deg);
		}
		75% {
			transform: translateY(-30px) rotate(15deg);
		}
		100% {
			transform: translateY(0) rotate(0deg);
		}
	}

	/* Diagonal float */
	@keyframes float-diagonal {
		0%,
		100% {
			transform: translate(0, 0) rotate(-12deg);
		}
		50% {
			transform: translate(-25px, -35px) rotate(-5deg);
		}
	}

	/* Gentle bounce */
	@keyframes bounce-gentle {
		0%,
		100% {
			transform: translateY(0) scale(1);
		}
		50% {
			transform: translateY(-20px) scale(1.05);
		}
	}
	@keyframes bounce-delayed {
		0%,
		100% {
			transform: translateY(0);
		}
		40% {
			transform: translateY(-25px);
		}
		60% {
			transform: translateY(-25px);
		}
	}

	/* Slow spin */
	@keyframes spin-slow {
		0% {
			transform: rotate(0deg);
		}
		100% {
			transform: rotate(360deg);
		}
	}

	/* Soft ping */
	@keyframes ping-slow {
		0%,
		100% {
			transform: scale(1);
			opacity: 0.8;
		}
		50% {
			transform: scale(1.3);
			opacity: 0.4;
		}
	}

	/* Twinkle effect */
	@keyframes twinkle {
		0%,
		100% {
			opacity: 0.3;
			transform: scale(0.8);
		}
		50% {
			opacity: 1;
			transform: scale(1.2);
		}
	}

	/* Shimmer lines */
	@keyframes shimmer {
		0%,
		100% {
			opacity: 0;
			transform: translateY(20px);
		}
		50% {
			opacity: 1;
			transform: translateY(-20px);
		}
	}
	@keyframes shimmer-delayed {
		0%,
		100% {
			opacity: 0;
			transform: translateX(-20px);
		}
		50% {
			opacity: 1;
			transform: translateX(20px);
		}
	}

	.animate-pulse-slow {
		animation: pulse-slow 8s ease-in-out infinite;
	}
	.animate-pulse-slower {
		animation: pulse-slower 10s ease-in-out infinite 2s;
	}
	.animate-drift-1 {
		animation: drift-1 12s ease-in-out infinite;
	}
	.animate-drift-2 {
		animation: drift-2 15s ease-in-out infinite 1s;
	}
	.animate-drift-3 {
		animation: drift-3 10s ease-in-out infinite 0.5s;
	}
	.animate-float-rotate {
		animation: float-rotate 7s ease-in-out infinite;
	}
	.animate-float-rotate-reverse {
		animation: float-rotate-reverse 8s ease-in-out infinite 1s;
	}
	.animate-float-diagonal {
		animation: float-diagonal 9s ease-in-out infinite;
	}
	.animate-bounce-gentle {
		animation: bounce-gentle 5s ease-in-out infinite;
	}
	.animate-bounce-delayed {
		animation: bounce-delayed 4s ease-in-out infinite 0.5s;
	}
	.animate-spin-slow {
		animation: spin-slow 20s linear infinite;
	}
	.animate-ping-slow {
		animation: ping-slow 3s ease-in-out infinite;
	}
	.animate-twinkle {
		animation: twinkle 2.5s ease-in-out infinite;
	}
	.animate-shimmer {
		animation: shimmer 6s ease-in-out infinite;
	}
	.animate-shimmer-delayed {
		animation: shimmer-delayed 7s ease-in-out infinite 2s;
	}
</style>
