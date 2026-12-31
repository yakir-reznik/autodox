import { db } from "~~/server/db";
import { formElementsTable, formsTable } from "~~/server/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { requireFormPermission } from "~~/server/utils/authorization";
import { remapConditionSources } from "~~/server/utils/formUploadJson";
import type { SaveElementsRequest } from "~~/app/types/form-builder";
import {
	findDuplicateNameGroups,
	type ElementForValidation,
} from "~~/shared/utils/fieldNameValidation";

export default defineEventHandler(async (event) => {
	const formId = Number(getRouterParam(event, "id"));

	if (isNaN(formId)) {
		throw createError({ statusCode: 400, message: "Invalid form ID" });
	}

	await requireFormPermission(event, formId, "edit_form");

	const body = await readBody(event);
	const { elements } = body;

	if (!Array.isArray(elements)) {
		throw createError({
			statusCode: 400,
			message: "Elements must be an array",
		});
	}

	// Reject duplicate field names within the same submission scope (root or repeater).
	// Same check runs client-side; this is defense-in-depth against direct API misuse.
	const validationPayload: ElementForValidation[] = elements.map((el) => ({
		id: el.id != null ? `id:${el.id}` : `tmp:${el.tempId}`,
		name: el.name ?? null,
		parentId:
			el.parentId == null
				? null
				: typeof el.parentId === "number"
					? `id:${el.parentId}`
					: `tmp:${el.parentId}`,
		type: el.type,
	}));
	const duplicates = findDuplicateNameGroups(validationPayload);
	if (duplicates.length > 0) {
		throw createError({
			statusCode: 400,
			message: "Duplicate field names within the same scope",
			data: { error: "duplicate_field_names", duplicates },
		});
	}

	return db.transaction(async (tx) => {
		// Serialize concurrent saves of the same form
		await tx.select({ id: formsTable.id }).from(formsTable).where(eq(formsTable.id, formId)).for("update");

		// Includes soft-deleted rows: undo after a save re-sends their ids to restore them
		const formElements = await tx
			.select({ id: formElementsTable.id, isDeleted: formElementsTable.isDeleted })
			.from(formElementsTable)
			.where(eq(formElementsTable.formId, formId));
		const ownedIds = new Set(formElements.map((el) => el.id));
		const receivedIds = new Set<number>(elements.filter(hasRealId).map((el) => el.id));

		if ([...receivedIds].some((id) => !ownedIds.has(id))) {
			throw createError({ statusCode: 400, message: "Element does not belong to this form" });
		}
		if (elements.some((el) => typeof el.parentId === "number" && !receivedIds.has(el.parentId))) {
			throw createError({ statusCode: 400, message: "Parent element is not part of this form" });
		}

		const idsToDelete = formElements
			.filter((el) => !el.isDeleted && !receivedIds.has(el.id))
			.map((el) => el.id);
		if (idsToDelete.length > 0) {
			await tx
				.update(formElementsTable)
				.set({ isDeleted: true })
				.where(
					and(eq(formElementsTable.formId, formId), inArray(formElementsTable.id, idsToDelete)),
				);
		}

		// First pass: insert new elements so every tempId has a real ID
		const tempIdToId = new Map<string, number>();
		const savedElements: { id: number; element: (typeof elements)[number] }[] = [];

		for (const element of elements) {
			if (hasRealId(element)) {
				savedElements.push({ id: element.id, element });
				continue;
			}

			const [{ insertId }] = await tx
				.insert(formElementsTable)
				.values({ formId, ...toColumns(element) });
			savedElements.push({ id: insertId, element });
			if (element.tempId) tempIdToId.set(element.tempId, insertId);
		}

		// Second pass: update all elements, resolving parent and condition references
		for (const { id, element } of savedElements) {
			const parentId =
				typeof element.parentId === "number"
					? element.parentId
					: (tempIdToId.get(element.parentId) ?? null);

			await tx
				.update(formElementsTable)
				.set({
					...toColumns(element),
					parentId,
					config: remapConditionSources(element.config, tempIdToId),
					isDeleted: false,
				})
				.where(and(eq(formElementsTable.id, id), eq(formElementsTable.formId, formId)));
		}

		const updatedElements = await tx.query.formElementsTable.findMany({
			where: and(eq(formElementsTable.formId, formId), eq(formElementsTable.isDeleted, false)),
			orderBy: (elements, { asc }) => [asc(elements.position)],
		});

		return {
			elements: updatedElements,
			mapping: Object.fromEntries(tempIdToId),
		};
	});
});

function hasRealId(element: { id?: unknown }) {
	return typeof element.id === "number" && element.id !== 0;
}

function toColumns(element: SaveElementsRequest["elements"][number]) {
	return {
		type: element.type,
		position: element.position,
		name: element.name || null,
		config: element.config,
		isRequired: element.isRequired || false,
	};
}
