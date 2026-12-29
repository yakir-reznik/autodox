import { db } from "~~/server/db";
import { formsTable, submissionsTable } from "~~/server/db/schema";
import { eq } from "drizzle-orm";
import { deliverWebhook } from "~~/server/utils/webhookDelivery";
import { isSubmissionExpired } from "~~/server/utils/submissionExpiry";

export default defineEventHandler(async (event) => {
	const token = getRouterParam(event, "token");

	if (!token) {
		throw createError({
			statusCode: 400,
			message: "Submission token is required",
		});
	}

	const body = await readBody(event);
	const { submissionData } = body;

	if (!submissionData || typeof submissionData !== "object") {
		throw createError({
			statusCode: 400,
			message: "Submission data is required",
		});
	}

	// Find the submission by token
	const [submission] = await db
		.select()
		.from(submissionsTable)
		.where(eq(submissionsTable.token, token))
		.limit(1);

	if (!submission) {
		throw createError({
			statusCode: 404,
			message: "Submission not found",
		});
	}

	// Check if submission is already locked
	if (submission.status === "locked") {
		throw createError({
			statusCode: 403,
			message: "This submission is locked and cannot be modified",
		});
	}

	// Check if submission is archived
	if (submission.isArchived) {
		throw createError({
			statusCode: 403,
			message: "Submission is archived",
		});
	}

	// Check if submission has expired
	if (isSubmissionExpired(submission)) {
		throw createError({
			statusCode: 403,
			message: "This submission link has expired",
		});
	}

	const form = await db.query.formsTable.findFirst({
		where: eq(formsTable.id, submission.formId),
	});

	if (!form) {
		throw createError({ statusCode: 404, message: "Form not found" });
	}

	if (form.status !== "published") {
		throw createError({ statusCode: 400, message: "Form is not published" });
	}

	const { allowPdfDownload, password } = resolveFormSettings(form, submission);
	requireFormPasswordVerified(event, form.id, password, token);

	// Update submission with data and lock it
	const now = new Date();
	await db
		.update(submissionsTable)
		.set({
			submissionData,
			status: "locked",
			submittedAt: now,
			lockedAt: now,
		})
		.where(eq(submissionsTable.token, token));

	// Trigger webhook delivery asynchronously (don't block the response)
	// Fire-and-forget pattern: start the promise but don't await it
	console.log(`[Webhook] Starting delivery for submission ${submission.id}, webhookUrl: ${submission.webhookUrl || "none"}`);
	deliverWebhook(submission.id, submission.webhookUrl)
		.then((result) => {
			console.log(`[Webhook] Delivery completed for submission ${submission.id}:`, result);
		})
		.catch((error) => {
			console.error(`[Webhook] Delivery failed for submission ${submission.id}:`, error);
		});

	return {
		success: true,
		message: "Form submitted successfully",
		token,
		allowPdfDownload: !!allowPdfDownload,
	};
});
