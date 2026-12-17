import z from "@deepseek-ai/schemastery";

/**
 * Host half of the conversation-toolkit bundle.
 *
 * The four switches live in this plugin's config instead of the browser:
 * the settings service takes over defaults from this schema, and the Client
 * half reads/writes the same namespace through `ctx.configForms`, so every
 * browser of this profile sees the same values.
 *
 * `.volatile()` marks a field as live-editable: changing it does not restart
 * the plugin fiber, which is what the settings form requires to show it.
 *
 * The "existing plugin switches" list is a Client-only feature: it reads and
 * writes other plugins' Config fields through the same `ctx.configForms`
 * channel, so this half keeps no routes and no other behaviour.
 */
export const Config = z.object({
	search: z.boolean().default(true).volatile().description("Find in the current conversation"),
	fuzzy: z
		.boolean()
		.default(true)
		.volatile()
		.description("Fuzzy matching for the find panel and @ candidates"),
	composerHeight: z.boolean().default(true).volatile().description("Drag the composer height"),
	actionsLeft: z.boolean().default(true).volatile().description("Decision buttons on the left"),
});

/** Host half does nothing: every behaviour lives in the Client module. */
export function apply() {}
