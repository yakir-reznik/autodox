import { eq } from "drizzle-orm";
import { usersTable } from "~~/server/db/schema";
import { db } from "~~/server/db";


export default defineOAuthGoogleEventHandler({
	config: {
		scope: ["email", "profile"],
	},
	async onSuccess(event, { user }) {
		const email = user.email;

		if (!email) {
			throw createError({
				statusCode: 400,
				statusMessage: "Google account has no email",
			});
		}

		if (!user.email_verified) {
			throw createError({
				statusCode: 403,
				statusMessage: "Google account email is not verified",
			});
		}

		const name = user.name || email.split("@")[0];

		// Check if user exists by email
		const existingUsers = await db
			.select()
			.from(usersTable)
			.where(eq(usersTable.email, email))
			.limit(1);

		let dbUser = existingUsers[0];

		if (!dbUser) {
			// Create new user with googleId and API key
			const apiKey = generateApiKey();
			const result = await db.insert(usersTable).values({
				email,
				name,
				role: "user",
				googleId: user.sub,
				apiKey,
			});

			const newUsers = await db
				.select()
				.from(usersTable)
				.where(eq(usersTable.id, Number(result[0].insertId)))
				.limit(1);

			dbUser = newUsers[0];
		} else {
			// Signup doesn't verify emails, so a password set before Google was linked
			// may belong to someone else and is cleared
			await db
				.update(usersTable)
				.set({
					lastLoginAt: new Date(),
					...(dbUser.googleId ? {} : { googleId: user.sub, password: null }),
				})
				.where(eq(usersTable.id, dbUser.id));
		}

		if (!dbUser) {
			throw createError({
				statusCode: 500,
				statusMessage: "Failed to create user",
			});
		}

		// Set user session
		await setUserSession(event, {
			user: {
				id: dbUser.id,
				email: dbUser.email,
				name: dbUser.name,
				roles: expandRoles(dbUser.role),
				apiKey: dbUser.apiKey ?? "",
			},
		});

		return sendRedirect(event, "/manage");
	},
	onError(event, error) {
		console.error("Google OAuth error:", error);
		return sendRedirect(event, "/login?error=google");
	},
});
