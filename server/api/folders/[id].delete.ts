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

	await requireFolderAccess(event, id);

	await db.delete(foldersTable).where(eq(foldersTable.id, id));

	return { success: true };
});
