import type { BuilderElement } from "~/types/form-builder";
import { interpolateFieldValues } from "~/utils/interpolate";

const allowedTags = new Set([
	"a",
	"br",
	"div",
	"em",
	"i",
	"li",
	"ol",
	"p",
	"strong",
	"b",
	"u",
	"ul",
]);

const voidTags = new Set(["br"]);

const tagAliases: Record<string, string> = { b: "strong", i: "em" };

// Matches every character of the input as one of: comment, script/style block, tag, text or a stray "<"
const TOKEN_REGEX =
	/<!--[\s\S]*?(?:-->|$)|<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)|<[!?][^<>]*>|<(\/?)([a-z0-9][a-z0-9:-]*)((?:"[^"]*"|'[^']*'|[^"'<>])*)>|[^<]+|</gi;

const ATTRIBUTE_REGEX = /([^\s"'<>\/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function getSafeHref(attrs: string): string | null {
	for (const [, name, doubleQuoted, singleQuoted] of attrs.matchAll(ATTRIBUTE_REGEX)) {
		if (name!.toLowerCase() !== "href") continue;

		// The scheme must appear literally, so entity-encoded schemes are rejected
		const href = (doubleQuoted ?? singleQuoted ?? "").trim();
		return /^(https?:|mailto:|tel:)/i.test(href) ? href : null;
	}
	return null;
}

function escapeAngleBrackets(value: string): string {
	return value.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// The value comes from HTML source, so existing entities are kept as they are
function escapeAttribute(value: string): string {
	return escapeAngleBrackets(value)
		.replace(/&(?!(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);)/gi, "&amp;")
		.replace(/"/g, "&quot;");
}

function rebuildTag(rawTag: string, isClosing: boolean, attrs: string): string {
	const tag = rawTag.toLowerCase();
	if (!allowedTags.has(tag)) return "";

	const outputTag = tagAliases[tag] ?? tag;
	if (isClosing) return voidTags.has(tag) ? "" : `</${outputTag}>`;

	const href = tag === "a" ? getSafeHref(attrs) : null;
	if (href) {
		return `<a href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer" class="text-primary underline">`;
	}
	return `<${outputTag}>`;
}

export function sanitizeRichTextHtml(html: string): string {
	return html
		.replace(TOKEN_REGEX, (token, _rawBlock, closing, rawTag, attrs) => {
			if (rawTag) return rebuildTag(rawTag, closing === "/", attrs);
			const isDropped = /^<[!?]|^<(script|style)\b/i.test(token);
			return isDropped ? "" : escapeAngleBrackets(token);
		})
		.trim();
}

export function interpolateRichTextHtml(
	html: string,
	elements: BuilderElement[],
	formData: Record<string, any>,
	prefillData: Record<string, any> = {},
): string {
	return sanitizeRichTextHtml(interpolateFieldValues(html, elements, formData, prefillData));
}
