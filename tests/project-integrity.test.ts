// Static checks (no server needed) that catch dangling references after files are removed.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { builtinModules } from "node:module"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { parse } from "vue/compiler-sfc"

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "")
const appDir = join(root, "app")

function walk(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name)
		return entry.isDirectory() ? walk(path) : [path]
	})
}

const appFiles = walk(appDir)
const codeFiles = [
	...appFiles,
	...["server", "scripts", "tests"].flatMap((dir) => walk(join(root, dir))),
].filter((file) => /\.(vue|ts)$/.test(file))
const appCode = codeFiles.filter((file) => file.startsWith(appDir))

const sources = new Map(codeFiles.map((file) => [file, readFileSync(file, "utf8")]))
const source = (file: string) => sources.get(file)!
const label = (file: string, detail: string) => `${relative(root, file)} → ${detail}`

function stripComments(code: string) {
	return code
		.replace(/<!--[\s\S]*?-->/g, "")
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/(^|\s)\/\/.*$/gm, "$1")
}

function importsOf(file: string): string[] {
	const code = stripComments(source(file))
	const pattern =
		/(?:^|[\s;])(?:import|export)\s+(?:[\w*{}\s,$]+?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g
	return [...code.matchAll(pattern)].map((match) => (match[1] ?? match[2])!)
}

function resolveLocal(file: string, specifier: string): string | null {
	if (/^(~~|@@)\//.test(specifier)) return join(root, specifier.slice(3))
	if (/^[~@]\//.test(specifier)) return join(appDir, specifier.slice(2))
	if (specifier.startsWith(".")) return resolve(dirname(file), specifier)
	return null
}

function moduleExists(path: string) {
	return ["", ".ts", ".vue", ".js", ".mjs", ".json", "/index.ts", "/index.vue"].some(
		(suffix) => existsSync(path + suffix) && statSync(path + suffix).isFile(),
	)
}

const pascal = (value: string) =>
	value
		.split(/[-_.\s]+/)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join("")
const words = (value: string) => pascal(value).match(/[A-Z][a-z0-9]*|[a-z0-9]+/g) ?? []

// Mirrors Nuxt naming: directory + file name, without repeating overlapping words.
function nuxtComponentName(file: string) {
	const segments = relative(join(appDir, "components"), file).replace(/\.vue$/, "").split("/")
	const name = segments.pop()!
	const prefix = segments.flatMap(words)
	if (name === "index") return prefix.join("")
	const nameWords = words(name)
	for (let start = 0; start < prefix.length; start++) {
		const tail = prefix.slice(start)
		if (tail.join("/") === nameWords.slice(0, tail.length).join("/")) {
			return [...prefix.slice(0, start), ...nameWords].join("")
		}
	}
	return [...prefix, ...nameWords].join("")
}

const componentFiles = appFiles.filter(
	(file) => file.startsWith(join(appDir, "components")) && file.endsWith(".vue"),
)
const uiDir = join(appDir, "components/ui")
const uiExports = appFiles
	.filter((file) => file.startsWith(uiDir) && file.endsWith("index.ts"))
	.flatMap((file) => [...source(file).matchAll(/default as (\w+)/g)].map((m) => `Ui${m[1]}`))

const knownComponents = new Set([
	...componentFiles.map(nuxtComponentName),
	...uiExports,
	// Vue, Nuxt and module components
	...["Transition", "TransitionGroup", "KeepAlive", "Teleport", "Suspense", "Component", "Slot"],
	...["RouterLink", "RouterView", "NuxtLink", "NuxtPage", "NuxtLayout", "NuxtRouteAnnouncer"],
	...["NuxtLoadingIndicator", "NuxtErrorBoundary", "ClientOnly", "DevOnly", "Head", "Title"],
	...["Icon", "Shiki", "AuthState"],
])

function componentTags(file: string): string[] {
	const tags = new Set<string>()
	const visit = (node: any) => {
		// ElementTypes.COMPONENT === 1
		if (node.type === 1 && node.tagType === 1) tags.add(node.tag)
		node.children?.forEach(visit)
	}
	const ast = parse(source(file), { filename: file }).descriptor.template?.ast
	if (ast) visit(ast)
	return [...tags]
}

function identifiersImportedBy(file: string) {
	const code = stripComments(source(file))
	return new Set(
		[...code.matchAll(/import\s+([\w*{}\s,$]+?)\s+from/g)].flatMap(
			(match) => match[1]!.match(/[\w$]+/g) ?? [],
		),
	)
}

// "/manage/form/${id}/edit?x=1" → ["manage", "form", null, "edit"]; null matches any segment
function pathSegments(path: string): Array<string | null> {
	return path
		.replace(/\$\{[^}]*\}/g, "\0")
		.replace(/[?#].*$/, "")
		.split("/")
		.filter(Boolean)
		.map((segment) => (segment.includes("\0") ? null : segment))
}

function matches(path: string, routes: string[][]) {
	const wanted = pathSegments(path)
	return routes.some(
		(route) =>
			route.length === wanted.length &&
			route.every((segment, i) => segment.startsWith("[") || wanted[i] === null || segment === wanted[i]),
	)
}

const pageRoutes = appFiles
	.filter((file) => file.startsWith(join(appDir, "pages")) && file.endsWith(".vue"))
	.map((file) =>
		relative(join(appDir, "pages"), file)
			.replace(/\.vue$/, "")
			.split("/")
			.filter((segment) => segment !== "index"),
	)

// The [...].ts catch-all only returns 404s, so it must not count as a match.
const apiRoutes = codeFiles
	.filter((file) => file.startsWith(join(root, "server/api")) && !file.includes("[..."))
	.map((file) =>
		relative(join(root, "server"), file)
			.replace(/(\.(get|post|put|patch|delete))?\.ts$/, "")
			.split("/")
			.filter((segment) => segment !== "index"),
	)
const serverRoutesDir = join(root, "server/routes")
const otherServerRoutes = existsSync(serverRoutesDir)
	? walk(serverRoutesDir).map((file) =>
			relative(serverRoutesDir, file)
				.replace(/(\.(get|post|put|patch|delete))?\.ts$/, "")
				.split("/"),
		)
	: []

describe("Project integrity", () => {
	it("finds the project files it is meant to check", () => {
		expect(componentFiles.length).toBeGreaterThan(50)
		expect(pageRoutes.length).toBeGreaterThan(10)
		expect(apiRoutes.length).toBeGreaterThan(20)
	})

	it("every local import points to an existing file", () => {
		const broken = codeFiles.flatMap((file) =>
			importsOf(file)
				.filter((specifier) => {
					const path = resolveLocal(file, specifier)
					return path !== null && !moduleExists(path)
				})
				.map((specifier) => label(file, specifier)),
		)
		expect(broken).toEqual([])
	})

	it("every imported package is declared in package.json", () => {
		const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
		const declared = new Set(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }))
		// Provided by nuxt / nitro
		const provided = new Set(["h3", "nitropack", "ofetch", "ufo", "vitest", ...builtinModules])
		const missing = codeFiles.flatMap((file) =>
			importsOf(file)
				.filter((specifier) => resolveLocal(file, specifier) === null)
				.filter((specifier) => !/^(node:|#)/.test(specifier))
				.map((specifier) =>
					specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/"),
				)
				.filter((name) => !declared.has(name) && !provided.has(name))
				.map((name) => label(file, name)),
		)
		expect(missing).toEqual([])
	})

	it("every component used in a template exists", () => {
		const unknown = appCode
			.filter((file) => file.endsWith(".vue"))
			.flatMap((file) => {
				const imported = identifiersImportedBy(file)
				return componentTags(file)
					.filter((tag) => {
						const name = pascal(tag.split(".")[0]!)
						const isSelf = file.endsWith(`/${name}.vue`)
						return (
							!isSelf &&
							!imported.has(tag) &&
							!imported.has(name) &&
							!knownComponents.has(name.replace(/^Lazy/, ""))
						)
					})
					.map((tag) => label(file, `<${tag}>`))
			})
		expect(unknown).toEqual([])
	})

	it("every internal link points to an existing page", () => {
		const linkPattern =
			/(?:\bto=|\bhref=|\bto:\s*|\bpath:\s*|navigateTo\(\s*|\.(?:push|replace)\(\s*)["'`]{1,2}(\/[^"'`]*)["'`]/g
		const broken = appCode.flatMap((file) =>
			[...stripComments(source(file)).matchAll(linkPattern)]
				.map((match) => match[1]!)
				.filter((path) => !path.startsWith("/api/") && !path.startsWith("//"))
				.filter((path) => !existsSync(join(root, "public", path.replace(/[?#].*$/, ""))) || path === "/")
				.filter((path) => !matches(path, pageRoutes) && !matches(path, otherServerRoutes))
				.map((path) => label(file, path)),
		)
		expect(broken).toEqual([])
	})

	it("every API path used by the app has an endpoint", () => {
		const broken = appCode.flatMap((file) =>
			[...stripComments(source(file)).matchAll(/["'`](\/api\/[^"'`\s]*)["'`]/g)]
				.map((match) => match[1]!)
				.filter((path) => !matches(path, apiRoutes))
				.map((path) => label(file, path)),
		)
		expect(broken).toEqual([])
	})

	it("every referenced static asset exists in public/", () => {
		const assetPattern = /["'`(](\/[\w\-/.]+\.(?:png|jpe?g|svg|webp|gif|ico|css|woff2?|ttf|webmanifest))["'`)?]/g
		const files = [...appCode, join(root, "nuxt.config.ts"), ...appFiles.filter((f) => f.endsWith(".css"))]
		const missing = files.flatMap((file) =>
			[...stripComments(readFileSync(file, "utf8")).matchAll(assetPattern)]
				.map((match) => match[1]!)
				.filter((path) => !existsSync(join(root, "public", path)))
				.map((path) => label(file, path)),
		)
		expect(missing).toEqual([])
	})
})
