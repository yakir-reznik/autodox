import { THEMES } from "~/types/themes";
import type { Theme, FormTheme } from "~/types/themes";

export { THEMES };
export type { Theme, FormTheme };

export function getThemeDefinition(themeId: string): Theme {
	return THEMES.find((t) => t.id === themeId) ?? THEMES.find((t) => t.id === "ocean")!;
}
