import { db } from "~~/server/db";
import { foldersTable } from "~~/server/db/schema";
import { eq } from "drizzle-orm";
import { requireFolderAccess, requireRoles } from "~~/server/utils/authorization";

export default defineEventHandler(async (event) => {
	await requireRoles(event, ["user"]);
	const id = parseInt(getRouterParam(event, "id") || "0");

	if (!id) {
		throw createError({ statusCode: 400, message: "Invalid folder ID" });
	}

	const body = await readBody(event);

	if (!body.name) {
		throw createError({ statusCode: 400, message: "Name is required" });
	}

	await requireFolderAccess(event, id);

	await db.update(foldersTable).set({ name: body.name }).where(eq(foldersTable.id, id));

	return db.query.foldersTable.findFirst({ where: (t, { eq }) => eq(t.id, id) });
});
