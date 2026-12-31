import { db } from "~~/server/db";
import { formsTable, formElementsTable } from "~~/server/db/schema";
import { eq, asc } from "drizzle-orm";
import { requireFormPermission } from "~~/server/utils/authorization";
import { remapConditionSources } from "~~/server/utils/formUploadJson";

export default defineEventHandler(async (event) => {
	const id = Number(getRouterParam(event, "id"));

	if (isNaN(id)) {
		throw createError({ statusCode: 400, message: "Invalid form ID" });
	}

	const { session, permissions } = await requireFormPermission(event, id, "view");

	const sourceForm = await db.query.formsTable.findFirst({
		where: eq(formsTable.id, id),
		with: {
			folder: true,
			elements: {
				where: eq(formElementsTable.isDeleted, false),
				orderBy: [asc(formElementsTable.position)],
			},
		},
	});

	if (!sourceForm) {
		throw createError({ statusCode: 404, message: "Form not found" });
	}

	const isAdmin = session.user.roles.includes("admin");
	const canUseFolder = isAdmin || sourceForm.folder?.createdBy === session.user.id;

	return db.transaction(async (tx) => {
		const [{ insertId: newFormId }] = await tx.insert(formsTable).values({
			title: `${sourceForm.title} (העתק)`,
			description: sourceForm.description,
			folderId: canUseFolder ? sourceForm.folderId : null,
			status: "draft",
			theme: sourceForm.theme,
			webhookUrl: sourceForm.webhookUrl,
			webhookIncludePdf: sourceForm.webhookIncludePdf,
			allowPdfDownload: sourceForm.allowPdfDownload,
			// The copy's owner can read its password, so only copy it for users who can already see it
			password: permissions.has("edit_form") ? sourceForm.password : null,
			allowPublicSubmissions: sourceForm.allowPublicSubmissions,
			createdBy: session.user.id,
		});

		// Pass 1: insert all elements so every old ID has a new one
		const oldIdToNewId = new Map<string, number>();
		for (const element of sourceForm.elements) {
			const [{ insertId }] = await tx.insert(formElementsTable).values({
				formId: newFormId,
				type: element.type,
				position: element.position,
				name: element.name,
				config: element.config,
				isRequired: element.isRequired,
			});
			oldIdToNewId.set(String(element.id), insertId);
		}

		// Pass 2: point parents and condition sources at the new IDs
		for (const element of sourceForm.elements) {
			await tx
				.update(formElementsTable)
				.set({
					parentId: oldIdToNewId.get(String(element.parentId)) ?? null,
					config: remapConditionSources(element.config, oldIdToNewId),
				})
				.where(eq(formElementsTable.id, oldIdToNewId.get(String(element.id))!));
		}

		return tx.query.formsTable.findFirst({ where: eq(formsTable.id, newFormId) });
	});
});
