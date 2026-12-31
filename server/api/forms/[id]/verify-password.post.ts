import { db } from "~~/server/db";
import { formsTable, submissionsTable } from "~~/server/db/schema";
import { and, eq } from "drizzle-orm";
import { isSubmissionExpired } from "~~/server/utils/submissionExpiry";

export default defineEventHandler(async (event) => {
	const id = Number(getRouterParam(event, "id"));
	if (isNaN(id)) {
		throw createError({
			statusCode: 400,
			message: "Invalid form ID",
		});
	}

	const body = await readBody(event);
	const { token, password } = body;

	if (!password || typeof password !== "string") {
		throw createError({
			statusCode: 400,
			message: "Password is required",
		});
	}

	if (token && typeof token !== "string") {
		throw createError({
			statusCode: 400,
			message: "Invalid submission token",
		});
	}

	// Fetch the form
	const form = await db.query.formsTable.findFirst({
		where: eq(formsTable.id, id),
	});

	if (!form) {
		throw createError({
			statusCode: 404,
			message: "Form not found",
		});
	}

	// Fetch submission if token provided
	let submission = null;

	if (token) {
		submission = await db.query.submissionsTable.findFirst({
			where: and(eq(submissionsTable.token, token), eq(submissionsTable.formId, id)),
		});

		if (submission && isSubmissionExpired(submission)) {
			throw createError({
				statusCode: 410,
				message: "Submission link has expired",
			});
		}
	}

	// Determine effective password (submission override > form default)
	const { password: effectivePassword } = resolveFormSettings(form, submission);

	// If no password protection exists
	if (!effectivePassword) {
		throw createError({
			statusCode: 400,
			message: "This form does not require a password",
		});
	}

	// Plain text password comparison
	if (password !== effectivePassword) {
		throw createError({
			statusCode: 401,
			message: "Invalid password",
		});
	}

	setFormPasswordVerified(event, id, password, token);

	return {
		success: true,
	};
});
