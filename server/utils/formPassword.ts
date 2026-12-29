import { createHmac, timingSafeEqual } from "crypto";
import type { H3Event } from "h3";

function getCookieName(formId: number, token?: string | null) {
	return token ? `form_pwd_${token}` : `form_pwd_${formId}`;
}

// Signing the password itself means changing it revokes earlier verifications
function signVerification(event: H3Event, formId: number, password: string, token?: string | null) {
	return createHmac("sha256", useRuntimeConfig(event).session.password)
		.update(JSON.stringify(["form-password", formId, token ?? null, password]))
		.digest("hex");
}

export function setFormPasswordVerified(
	event: H3Event,
	formId: number,
	password: string,
	token?: string | null,
) {
	setCookie(
		event,
		getCookieName(formId, token),
		signVerification(event, formId, password, token),
		{
			httpOnly: true,
			secure: process.env.NODE_ENV === "production",
			sameSite: "lax",
			maxAge: 60 * 60 * 24, // 24 hours
			path: "/",
		},
	);
}

export function isFormPasswordVerified(
	event: H3Event,
	formId: number,
	password: unknown,
	token?: string | null,
) {
	if (!password) return true;

	const cookie = Buffer.from(getCookie(event, getCookieName(formId, token)) ?? "");
	const expected = Buffer.from(signVerification(event, formId, String(password), token));
	return cookie.length === expected.length && timingSafeEqual(cookie, expected);
}

export function requireFormPasswordVerified(
	event: H3Event,
	formId: number,
	password: unknown,
	token?: string | null,
) {
	if (!isFormPasswordVerified(event, formId, password, token)) {
		throw createError({
			statusCode: 403,
			message: "יש להזין את סיסמת הטופס לפני השליחה. רעננו את העמוד ונסו שוב.",
		});
	}
}
