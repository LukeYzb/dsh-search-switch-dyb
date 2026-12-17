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
 * Besides the config this half exposes one local-only route used by the
 * "AI fallback" of the switch picker: it forwards the user's description plus
 * the already-known boolean switches to the configured default model and
 * returns the model's JSON suggestion. The route never reads or writes plugin
 * configuration; the Client half owns every write through `ctx.configForms`.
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

/** Client-callable route for the AI switch suggestion (loopback only). */
export const AI_SWITCH_ROUTE = "/plugins/conversation-toolkit-dyb/ai-switch";

const MAX_BODY_BYTES = 256 * 1024;
const MAX_QUERY_CHARS = 400;
const MAX_CANDIDATES = 400;
const MAX_MATCHES = 3;
const AI_TIMEOUT_MS = 25_000;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

const AI_SYSTEM = [
	"You help the user find an existing plugin switch from a closed candidate list.",
	"The list only contains top-level boolean fields of Host plugin Config schemas (each item: ns, key, label, volatile).",
	"Rules:",
	"1. Only choose items from the candidate list. Never invent an ns or key.",
	"2. Return at most 3 matches, ordered by relevance. If nothing fits, return an empty matches array.",
	"3. When nothing fits, explain briefly in noneReason.",
	"4. Reply with exactly one JSON object and nothing else (no markdown fences, no commentary).",
	'   Shape: {"matches":[{"ns":"...","key":"...","why":"..."}],"noneReason":"..."}',
	"5. Write why and noneReason in the language named by the user message's 输出语言 / Output language field.",
].join("\n");

/** Host name of a Host header value: lower-cased, port stripped, IPv6 quoted form kept. */
function hostnameOfHost(host) {
	const text = String(host ?? "").trim().toLowerCase();
	if (text === "") return "";
	if (text.startsWith("[")) {
		const end = text.indexOf("]");
		return end === -1 ? text : text.slice(0, end + 1);
	}
	const colon = text.lastIndexOf(":");
	if (colon === -1) return text;
	if (text.slice(0, colon).includes(":")) return text;
	return /^\d+$/.test(text.slice(colon + 1)) ? text.slice(0, colon) : text;
}

/** True only for local (loopback) callers: same rule the other `/plugins/*` routes use. */
function loopbackRequest(req) {
	const host = req.headers.host;
	if (host === undefined || host === null || String(host).trim() === "") return false;
	if (!LOOPBACK_HOSTS.has(hostnameOfHost(host))) return false;
	const origin = req.headers.origin;
	if (origin === undefined || origin === null || String(origin).trim() === "") return true;
	try {
		return LOOPBACK_HOSTS.has(new URL(String(origin)).hostname);
	} catch (error) {
		return false;
	}
}

function writeJson(res, status, payload) {
	const body = JSON.stringify(payload);
	res.writeHead(status, {
		"Content-Type": "application/json; charset=utf-8",
		"Content-Length": Buffer.byteLength(body),
		"Cache-Control": "no-store",
	});
	res.end(body);
}

/** Read one JSON body with a hard size cap. */
function readJsonBody(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		let size = 0;
		let settled = false;
		const fail = (error) => {
			if (settled) return;
			settled = true;
			reject(error);
		};
		req.on("data", (chunk) => {
			size += chunk.length;
			if (size > MAX_BODY_BYTES) {
				fail(new Error("body-too-large"));
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => {
			if (settled) return;
			settled = true;
			try {
				resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
			} catch (error) {
				reject(new Error("bad-json"));
			}
		});
		req.on("error", fail);
	});
}

/** Keep only well-formed candidate records; labels are bounded for the prompt. */
function sanitiseCandidates(raw) {
	const out = [];
	if (!Array.isArray(raw)) return out;
	for (const item of raw) {
		if (out.length >= MAX_CANDIDATES) break;
		if (item === null || typeof item !== "object") continue;
		const ns = typeof item.ns === "string" ? item.ns.trim() : "";
		const key = typeof item.key === "string" ? item.key.trim() : "";
		if (ns === "" || key === "" || ns.length > 200 || key.length > 200) continue;
		out.push({
			ns,
			key,
			label: typeof item.label === "string" ? item.label.trim().slice(0, 200) : key,
			volatile: item.volatile === true,
		});
	}
	return out;
}

/** Turn a model reply into the wire answer, dropping anything outside the candidate list. */
function parseSuggestion(text, candidates) {
	let body = String(text ?? "").trim();
	body = body.replace(/^```(?:json)?\s*/iu, "").replace(/```$/u, "").trim();
	const start = body.indexOf("{");
	const end = body.lastIndexOf("}");
	if (start === -1 || end === -1 || end < start) throw new Error("no-json-object");
	const parsed = JSON.parse(body.slice(start, end + 1));
	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not-an-object");
	const known = new Map(candidates.map((item) => [item.ns + "\u0000" + item.key, item]));
	const matches = [];
	const raw = Array.isArray(parsed.matches) ? parsed.matches : [];
	for (const item of raw) {
		if (matches.length >= MAX_MATCHES) break;
		if (item === null || typeof item !== "object") continue;
		const ns = typeof item.ns === "string" ? item.ns.trim() : "";
		const key = typeof item.key === "string" ? item.key.trim() : "";
		if (!known.has(ns + "\u0000" + key)) continue;
		matches.push({
			ns,
			key,
			why: typeof item.why === "string" ? item.why.trim().slice(0, 300) : "",
		});
	}
	const noneReason = typeof parsed.noneReason === "string" ? parsed.noneReason.trim().slice(0, 300) : "";
	return { matches, noneReason };
}

/** Consume the streamed completion and return the concatenated text. */
async function collectText(stream) {
	let text = "";
	for await (const chunk of stream) {
		if (chunk === null || chunk === undefined) continue;
		if (chunk.type === "text-delta") {
			text += chunk.text;
		} else if (chunk.type === "finish") {
			const reason = chunk.reason;
			if (reason !== undefined && reason !== null && reason.kind !== "stop") {
				const failure = reason.kind === "error" ? reason.failure : undefined;
				const message = failure !== undefined && failure !== null ? String(failure.message ?? failure.code ?? "failed") : reason.kind;
				throw new Error("model-ended:" + message);
			}
			break;
		}
	}
	return text;
}

/** Register the loopback-only AI suggestion route; missing services answer 503 instead of 404. */
function mountRoute(ctx) {
	ctx.inject(["webServer"], (scope) => {
		scope.effect(() => {
			const dispose = scope.webServer.register({
				kind: "exact",
				path: AI_SWITCH_ROUTE,
				handler: async (req, res) => {
					if (!loopbackRequest(req)) {
						writeJson(res, 403, { error: "request-not-trusted" });
						return;
					}
					if (req.method !== "POST") {
						writeJson(res, 405, { error: "method-not-allowed" });
						return;
					}
					let input;
					try {
						input = await readJsonBody(req);
					} catch (error) {
						writeJson(res, 400, { error: "bad-body" });
						return;
					}
					if (input === null || typeof input !== "object" || Array.isArray(input)) {
						writeJson(res, 400, { error: "bad-body" });
						return;
					}
					const query = typeof input.query === "string" ? input.query.trim().slice(0, MAX_QUERY_CHARS) : "";
					if (query === "") {
						writeJson(res, 400, { error: "empty-query" });
						return;
					}
					const locale = input.locale === "en" ? "en" : "zh";
					const candidates = sanitiseCandidates(input.candidates);
					const llm = ctx.get("llm");
					const defaultModel = ctx.get("agentDefaultModel");
					if (llm === undefined || llm === null || typeof llm.stream !== "function" || defaultModel === undefined || defaultModel === null) {
						writeJson(res, 503, { error: "llm-unavailable" });
						return;
					}
					let selection;
					try {
						selection = defaultModel.currentSelection();
					} catch (error) {
						selection = undefined;
					}
					if (selection === undefined || selection === null || typeof selection.provider !== "string" || typeof selection.model !== "string") {
						writeJson(res, 503, { error: "llm-unavailable" });
						return;
					}
					const language = locale === "en" ? "English" : "中文";
					const prompt = [
						"用户想找的开关描述：" + query,
						"输出语言 / Output language: " + language,
						"候选开关（closed candidate list）:",
						JSON.stringify(candidates),
					].join("\n");
					const controller = new AbortController();
					const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
					const onClose = () => {
						if (!res.writableEnded) controller.abort();
					};
					res.on("close", onClose);
					try {
						const text = await collectText(
							llm.stream({
								provider: selection.provider,
								model: selection.model,
								system: AI_SYSTEM,
								messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
								temperature: 0,
								maxTokens: 500,
								signal: controller.signal,
							}),
						);
						let suggestion;
						try {
							suggestion = parseSuggestion(text, candidates);
						} catch (error) {
							writeJson(res, 502, { error: "bad-output" });
							return;
						}
						writeJson(res, 200, suggestion);
					} catch (error) {
						const message = controller.signal.aborted ? "aborted" : "llm-failed";
						writeJson(res, controller.signal.aborted ? 504 : 502, { error: message });
					} finally {
						clearTimeout(timer);
						res.off("close", onClose);
					}
				},
			});
			return () => {
				if (typeof dispose === "function") dispose();
			};
		}, "conversation-toolkit: ai switch route");
	});
}

export function apply(ctx) {
	mountRoute(ctx);
}
