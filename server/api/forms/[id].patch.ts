import { db } from "~~/server/db";
import { formsTable } from "~~/server/db/schema";
import { eq } from "drizzle-orm";
import { requireFolderAccess, requireFormPermission } from "~~/server/utils/authorization";
import { assertSafeWebhookUrl } from "~~/server/utils/webhookUrl";

const ALLOWED_FIELDS = [
	"title",
	"description",
	"status",
	"theme",
	"folderId",
	"password",
	"allowPublicSubmissions",
	"webhookUrl",
	"webhookIncludePdf",
	"allowPdfDownload",
] as const;

export default defineEventHandler(async (event) => {
	const id = Number(getRouterParam(event, "id"));
	if (isNaN(id)) {
		throw createError({ statusCode: 400, message: "Invalid form ID" });
	}

	// Check user is allowed to edit form
	const { session, form: currentForm } = await requireFormPermission(event, id, "edit_form");

	const body = await readBody(event);

	// Pick only allowed fields that are present in the request
	const updates = Object.fromEntries(
		ALLOWED_FIELDS.filter((key) => key in body).map((key) => [key, body[key]]),
	);

	if (Object.keys(updates).length === 0) {
		throw createError({ statusCode: 400, message: "No fields to update" });
	}

	if ("folderId" in updates && updates.folderId !== currentForm.folderId) {
		const isAdmin = session.user.roles.includes("admin");
		if (!isAdmin && currentForm.createdBy !== session.user.id) {
			throw createError({ statusCode: 403, message: "Only the form owner can move it" });
		}
		if (updates.folderId !== null) await requireFolderAccess(event, updates.folderId);
	}

	if (updates.webhookUrl) await assertSafeWebhookUrl(updates.webhookUrl);

	await db
		.update(formsTable)
		.set({ ...updates, updatedBy: session.user.id })
		.where(eq(formsTable.id, id));

	const form = await db.query.formsTable.findFirst({
		where: eq(formsTable.id, id),
	});

	if (!form) {
		throw createError({ statusCode: 404, message: "Form not found" });
	}

	return form;
});
