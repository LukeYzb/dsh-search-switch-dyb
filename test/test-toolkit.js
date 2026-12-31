/**
 * jsdom 测试：dsh-search-switch-dyb —— 一个包、四个开关、搜索与布局功能。
 * 覆盖：模块形状 / 三个槽位注册 / 四个样式片段 / 设置行四个开关 /
 * 开关对功能的影响（样式段装卸、把手消失、放大镜消失、Ctrl+F 让给浏览器）/
 * 搜索命中与噪声过滤 / 折叠展开 / 面板高度拖动与记忆 / DSH 0.4 searchStream 适配。
 *
 * 首次运行前在仓库根目录：
 *   node scripts/dev-link.mjs
 *   cd test && npm install --no-audit --no-fund --registry https://registry.npmjs.org
 * 运行：node test/test-toolkit.js（在仓库根目录或 test/ 均可）
 */
const { JSDOM } = require("jsdom");
const path = require("node:path");

const dom = new JSDOM(
	`<!doctype html><html><head><style data-host-css>
		.mna1RW_actionRow{justify-content:flex-end;display:flex}
		.mna1RW_actions{margin-left:auto;justify-content:flex-end;display:flex}
		.Mbwy4a_footer{justify-content:space-between;display:flex}
		.LVzXQa_footer{justify-content:space-between;display:flex}
	</style></head><body>
		<div id="root">
			<div data-conversation-scroll>
				<div data-chat-flow>
					<div data-chat-flow-key="k1" data-chat-flow-kind="message" data-chat-turn="0">
						<div data-message-bubble><p>帮我把输入框高度调整一下</p></div>
					</div>
					<div data-chat-flow-key="k2" data-chat-flow-kind="tool" data-chat-turn="0">
						<div data-tool="Pwsh"><pre>输入框高度上限是 336px</pre></div>
					</div>
					<div data-chat-flow-key="k3" data-chat-flow-kind="message" data-chat-turn="1">
						<div hidden="until-found"><span>折叠里的输入框高度说明</span></div>
					</div>
					<div data-chat-flow-key="k4" data-chat-flow-kind="message" data-chat-turn="2">
						<div>输入框的当前高度已经够用</div>
					</div>
					<div data-chat-flow-key="k5" data-chat-flow-kind="message" data-chat-turn="3">
						<div>输入框里写了很多东西但后面只有高这一个字</div>
					</div>
				</div>
				<div data-composer-seat><div data-input-scroll></div></div>
			</div>
			<div data-approval-key="approval:1">
				<div><div class="mna1RW_strip">等待审批</div><div class="mna1RW_actionRow"><div class="mna1RW_actions"><button>拒绝</button><button>允许一次</button></div></div></div>
			</div>
			<div data-approval-key="approval:2">
				<div><div class="mna1RW_actionRow"><label class="mna1RW_remember"><input type="checkbox" />记住选择</label><div class="mna1RW_actions"><button>拒绝</button><button>允许</button></div></div></div>
			</div>
			<div id="header-host"></div>
			<div id="grip-host"></div>
			<div id="settings-host"></div>
		</div>
	</body></html>`,
	{ url: "http://localhost/", pretendToBeVisual: true },
);

const { window } = dom;
global.window = window;
global.document = window.document;
global.navigator = window.navigator;
global.NodeFilter = window.NodeFilter;
global.Node = window.Node;
global.MutationObserver = window.MutationObserver;
global.Event = window.Event;
global.CustomEvent = window.CustomEvent;
global.MouseEvent = window.MouseEvent;
global.HTMLElement = window.HTMLElement;
global.requestAnimationFrame = (cb) => window.setTimeout(cb, 0);
global.localStorage = window.localStorage;

class FakeHighlight {
	constructor(...ranges) {
		this.ranges = [...ranges];
	}
	add(range) {
		this.ranges.push(range);
	}
}
const highlightStore = new Map();
const cssShim = {
	highlights: {
		set(k, v) {
			highlightStore.set(k, v);
		},
		delete(k) {
			return highlightStore.delete(k);
		},
		get(k) {
			return highlightStore.get(k);
		},
	},
};
Object.defineProperty(window, "CSS", { value: cssShim, configurable: true, writable: true });
Object.defineProperty(window, "Highlight", { value: FakeHighlight, configurable: true, writable: true });
global.CSS = cssShim;
global.Highlight = FakeHighlight;
window.Range.prototype.getBoundingClientRect = function () {
	return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
};

const React = require("react");
const ReactDOMClient = require("react-dom/client");
const ReactDOM = require("react-dom");

const failures = [];
function check(label, condition, detail) {
	if (condition) console.log("  ok   " + label);
	else {
		failures.push(label + (detail === undefined ? "" : " :: " + detail));
		console.log("  FAIL " + label + (detail === undefined ? "" : " :: " + detail));
	}
}
const tick = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));

function Icon(props) {
	return React.createElement("svg", { width: props.size || 16, height: props.size || 16, "data-icon": "" });
}
function Switch(props) {
	return React.createElement(
		"button",
		{
			type: "button",
			role: "switch",
			"aria-checked": props.checked === true,
			"aria-label": props.label,
			disabled: props.disabled === true,
			onClick: () => props.onChange(!props.checked),
		},
		props.checked ? "on" : "off",
	);
}
const primitives = {
	IconSearchOutlineRegular: Icon,
	IconSlidersTwoOutlineRegular: Icon,
	IconChevronUpOutlineRegular: Icon,
	IconChevronDownOutlineRegular: Icon,
	IconCloseOutlineRegular: Icon,
	Switch,
};

(async () => {
	console.log("# module + apply");
	let captured = null;
	window.__ModuleLoader__ = { load: (registration) => (captured = registration) };
	// client.js 是 ESM（包里 type: module），用动态 import 载入
	await import(require("node:url").pathToFileURL(path.resolve(__dirname, "..", "client.js")).href);
	check("loader.load called", captured !== null);
	check("registration id", captured && captured.id === "dsh-search-switch-dyb", captured && captured.id);

	const pluginModule = captured.factory((specifier) => {
		if (specifier === "react") return React;
		if (specifier === "react-dom") return ReactDOM;
		if (specifier === "@deepseek-ai/dsh-client-ui-primitives") return primitives;
		throw new Error("unexpected require: " + specifier);
	});
	check("factory returns apply", typeof pluginModule.apply === "function");
	check("inject has slots+locale", pluginModule.inject.includes("slots") && pluginModule.inject.includes("locale"));

	const dictionaries = {};
	const slots = {};
	// 假会话服务：DSH 0.4 的 searchStream 优先；同时留一个旧 search 探针，确认新接口存在时不会回退。
	const openedSessions = [];
	const streamRequests = [];
	let streamDisabled = false;
	let streamIndexing = false;
	let legacySearchCalled = false;
	const sessionRows = {
		ids: ["session-1", "session-2"],
		byId: {
			"session-1": { displayTitle: "当前会话（测试）", cwd: "C:\\current", updatedAt: 1 },
			"session-2": { displayTitle: "另一个会话：发布记录", cwd: "C:\\other", updatedAt: 2 },
		},
		phase: "ready",
		projectionsBySession: {},
	};
	const sessionsFake = {
		list: {
			getSnapshot: () => sessionRows,
			subscribe: () => () => {},
		},
		searchStream(request, signal) {
			streamRequests.push({ request, signal });
			return (async function* () {
				if (streamDisabled) {
					yield { type: "done", hasMore: false, available: false, complete: true };
					return;
				}
				if (streamIndexing) {
					if (request.continuation === true) {
						yield {
							type: "matches",
							items: [
								{
									sessionId: "session-3",
									title: "补全后才出现的会话",
									field: "prompt",
									snippet: "索引补全词在补全后才出现",
									highlights: [],
								},
							],
						};
						yield {
							type: "done",
							hasMore: false,
							available: true,
							complete: true,
							progress: { state: "done" },
						};
					} else {
						yield {
							type: "matches",
							items: [
								{
									sessionId: "session-2",
									title: "另一个会话：发布记录",
									field: "prompt",
									snippet: "索引补全词先出现一部分",
									highlights: [],
								},
							],
						};
						yield {
							type: "done",
							hasMore: false,
							available: true,
							complete: false,
							progress: { state: "indexing" },
						};
					}
					return;
				}
				yield {
					type: "matches",
					items: [
						{
							sessionId: "session-2",
							title: "另一个会话：发布记录",
							field: "prompt",
							snippet: "这里是只有正文里才有的词",
							highlights: [],
						},
					],
				};
				yield { type: "done", hasMore: true, available: true, complete: true };
			})();
		},
		search() {
			legacySearchCalled = true;
			throw new Error("legacy sessions.search should not be used when searchStream exists");
		},
		binding() {
			return undefined;
		},
	};
	const uiWorkspaceFake = {
		openSession(sessionId) {
			openedSessions.push(sessionId);
		},
	};
	const ctx = {
		inject(deps, callback) {
			const scope = {
				sessions: sessionsFake,
				uiWorkspace: uiWorkspaceFake,
				effect: (fn) => {
					const disposer = fn();
					return typeof disposer === "function" ? disposer : () => {};
				},
			};
			return callback(scope);
		},
		effect(fn) {
			const disposer = fn();
			return typeof disposer === "function" ? disposer : () => {};
		},
		locale: {
			register(ns, locale, dict) {
				dictionaries[locale] = dict;
				return () => {};
			},
			bind(ns) {
				return (key) => {
					const dict = dictionaries.zh ?? {};
					return dict[key] === undefined ? key : dict[key];
				};
			},
		},
		slots: {
			inject(name, factory) {
				factory();
				return () => {};
			},
			register(config, component) {
				slots[config.name] = { config, component };
				return () => {};
			},
		},
	};
	pluginModule.apply(ctx);
	check("zh dictionary registered", Boolean(dictionaries.zh && dictionaries.zh["settings.title"]));
	check("en dictionary registered", Boolean(dictionaries.en && dictionaries.en["settings.title"]));
	check("header slot registered", Boolean(slots["conversation.session.header.utilities"]));
	check("composer overlay slot registered", Boolean(slots["conversation.input.overlay"]));
	check("settings section slot registered", Boolean(slots["settings.section"]));
	check("settings section icon registered", Boolean(slots["settings.section.icon"]));
	check(
		"settings section id",
		slots["settings.section"] !== undefined && slots["settings.section"].config.id === "search-switch-dyb",
		slots["settings.section"] && slots["settings.section"].config.id,
	);
	check(
		"settings section label resolves",
		typeof slots["settings.section"].config.label === "function"
			? slots["settings.section"].config.label() === "搜索和布局"
			: slots["settings.section"].config.label === "搜索和布局",
		typeof slots["settings.section"].config.label === "function" ? slots["settings.section"].config.label() : slots["settings.section"].config.label,
	);
	check("section nav label zh", dictionaries.zh["settings.nav"] === "搜索和布局", dictionaries.zh["settings.nav"]);
	check("section nav label en", dictionaries.en["settings.nav"] === "Search & Layout", dictionaries.en["settings.nav"]);
	check("no longer a general-settings row", !slots["settings.general.item"]);
	check(
		"header slot id namespaced",
		slots["conversation.session.header.utilities"].config.id === "search-switch-dyb.find",
	);
	const parts = () =>
		Array.from(document.querySelectorAll('style[data-plugin="dsh-search-switch-dyb"]')).map(
			(tag) => tag.dataset.part,
		);
	check("four style parts installed", parts().length === 4, parts().join(","));
	check("find styles", parts().includes("find"));
	check("settings styles", parts().includes("settings"));
	check("height styles", parts().includes("height"));
	check("actions styles", parts().includes("actions"));
	const actionsCss =
		document.querySelector('style[data-part="actions"]')?.textContent ?? "";
	check("actions rule targets approval card", actionsCss.includes("[data-approval-key]"));
	check("actions rule targets question footer", actionsCss.includes("[data-question-key] footer:has("));
	check("actions rule targets plan review", actionsCss.includes("[data-plan-review-key]"));
	check(
		"actions override approval group margin",
		actionsCss.includes('[data-approval-key] [class*="actionRow"] > [class*="actions"]') &&
			actionsCss.includes("margin-left: 0 !important"),
		actionsCss,
	);
	check("actions place approval group first", actionsCss.includes("order: -1 !important"), actionsCss);

	const t = (key) => (dictionaries.zh[key] === undefined ? key : dictionaries.zh[key]);

	console.log("# settings row");
	const settingsHost = document.getElementById("settings-host");
	const settingsRoot = ReactDOMClient.createRoot(settingsHost);
	const RowComponent = slots["settings.section"].component;
	settingsRoot.render(React.createElement(RowComponent, { t }));
	await tick(80);
	const row = settingsHost.querySelector(".ctk-settings");
	check("row rendered", row !== null);
	check("row title", row.querySelector(".ctk-title").textContent === "搜索和布局");
	const switches = row.querySelectorAll('[role="switch"]');
	check("four switches", switches.length === 4, "count=" + switches.length);
	check(
		"all switches default on",
		Array.from(switches).every((s) => s.getAttribute("aria-checked") === "true"),
	);
	const labels = Array.from(row.querySelectorAll(".ctk-itemLabel")).map((n) => n.textContent);
	check(
		"switch labels",
		labels.join("|") === "搜索当前会话|模糊匹配|拖动调整输入框高度|确认按钮靠左",
		labels.join("|"),
	);
	const switchOf = (index) => settingsHost.querySelectorAll('[role="switch"]')[index];

	console.log("# render features");
	const headerHost = document.getElementById("header-host");
	const headerRoot = ReactDOMClient.createRoot(headerHost);
	const HeaderComponent = slots["conversation.session.header.utilities"].component;
	const headerInject = slots["conversation.session.header.utilities"].config.inject();
	let presence = 0;
	// 假宿主历史翻页：第一次调用往消息流顶部插一条只有它才有的内容
	let historyLoaded = false;
	const inputActions = {
		async loadOlder() {
			if (historyLoaded) return;
			historyLoaded = true;
			const flow = document.querySelector("[data-chat-flow]");
			const row = document.createElement("div");
			row.setAttribute("data-chat-flow-key", "k-history");
			row.setAttribute("data-chat-flow-kind", "message");
			row.setAttribute("data-chat-turn", "0");
			row.textContent = "很久以前的历史专用词记录";
			flow.prepend(row);
		},
	};
	headerRoot.render(
		React.createElement(HeaderComponent, {
			t,
			...headerInject,
			sessionId: "session-1",
			inputActions,
			trackPresence: (on) => {
				presence += on ? 1 : -1;
				headerInject.trackPresence(on);
			},
		}),
	);
	const gripHost = document.getElementById("grip-host");
	const gripRoot = ReactDOMClient.createRoot(gripHost);
	gripRoot.render(
		React.createElement(slots["conversation.input.overlay"].component, {
			t,
			...slots["conversation.input.overlay"].config.inject(),
		}),
	);
	await tick(80);
	check("find trigger rendered", headerHost.querySelector(".ctk-trigger") !== null);
	check("presence tracked", presence === 1, "presence=" + presence);
	const grip = gripHost.querySelector(".ctk-grip");
	check("composer grip rendered", grip !== null && grip.getAttribute("role") === "separator");

	console.log("# search feature");
	headerHost.querySelector(".ctk-trigger").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(60);
	const panel = document.querySelector("body > .ctk-panel");
	check("panel portaled", panel !== null);
	const input = panel.querySelector(".ctk-input");
	check("input focused", document.activeElement === input);
	const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
	setter.call(input, "输入框高度");
	input.dispatchEvent(new window.Event("input", { bubbles: true }));
	await tick(260);
	const rows = panel.querySelectorAll(".ctk-row");
	check("four results (3 exact + 1 near within 5 chars)", rows.length === 4, "rows=" + rows.length);
	check("count label", panel.querySelector(".ctk-count").textContent === "1/4", panel.querySelector(".ctk-count").textContent);
	check("far-gap node excluded", !Array.from(rows).some((r) => r.textContent.includes("这一个字")));
	check(
		"near row tagged",
		Array.from(rows).some((r) => r.textContent.includes("近似")),
	);
	check(
		"composer text excluded",
		Array.from(rows).every((r) => !r.textContent.includes("不要搜到这里")),
	);
	check("highlights painted", highlightStore.has("dsh-search-switch-dyb"));
	input.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
	await tick(60);
	check("next match", panel.querySelector(".ctk-count").textContent === "2/4");

	console.log("# fuzzy in the find panel");
	const typeQuery = (value) => {
		setter.call(input, value);
		input.dispatchEvent(new window.Event("input", { bubbles: true }));
	};
	typeQuery("输高");
	await tick(300);
	let fuzzyRows = panel.querySelectorAll(".ctk-row");
	check("subsequence query finds matches", fuzzyRows.length === 4, "rows=" + fuzzyRows.length);
	check("subsequence query shows count", panel.querySelector(".ctk-count").textContent === "1/4");
	const firstMark = fuzzyRows[0]?.querySelector("mark");
	check(
		"near mark spans the gap",
		firstMark !== null && firstMark !== undefined && firstMark.textContent.includes("输") && firstMark.textContent.includes("高"),
		firstMark && firstMark.textContent,
	);
	typeQuery("输入框 高度");
	await tick(300);
	fuzzyRows = panel.querySelectorAll(".ctk-row");
	check("multi-word query matches", fuzzyRows.length === 4, "rows=" + fuzzyRows.length);
	typeQuery("输高");
	await tick(300);
	switchOf(1).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(300);
	check("fuzzy off: subsequence stops matching", panel.querySelectorAll(".ctk-row").length === 0);
	check("fuzzy off: no-result hint", panel.querySelector(".ctk-hint") !== null);
	switchOf(1).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(300);
	typeQuery("输高");
	await tick(300);
	check("fuzzy back on: matches return", panel.querySelectorAll(".ctk-row").length === 4);
	typeQuery("输入框高度");
	await tick(300);

	const panelStart = parseInt(panel.style.height, 10);
	const sizeGrip = panel.querySelector(".ctk-sizegrip");
	sizeGrip.dispatchEvent(
		new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientY: 300 }),
	);
	sizeGrip.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientY: 350 }));
	await tick(40);
	check("panel drag grows", parseInt(panel.style.height, 10) === panelStart + 50, panel.style.height);
	sizeGrip.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientY: 350 }));
	await tick(40);
	check(
		"panel height persisted",
		window.localStorage.getItem("dsh.conversation-toolkit:find-height") === String(panelStart + 50),
		window.localStorage.getItem("dsh.conversation-toolkit:find-height"),
	);
	console.log("# history paging");
	typeQuery("历史专用词");
	await tick(1400);
	check("paging triggered loadOlder", historyLoaded === true);
	check(
		"history paging finds the older message",
		panel.querySelectorAll(".ctk-row").length === 1,
		"rows=" + panel.querySelectorAll(".ctk-row").length,
	);

	input.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	await tick(60);
	check("escape closes panel", document.querySelector(".ctk-panel") === null);
	console.log("# switch: actions left off");
	switchOf(3).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(60);
	check("actions style removed", !parts().includes("actions"), parts().join(","));
	check(
		"settings persisted",
		JSON.parse(window.localStorage.getItem("dsh.conversation-toolkit:v1")).actionsLeft === false,
		window.localStorage.getItem("dsh.conversation-toolkit:v1"),
	);
	check("fourth switch reflects off", switchOf(3).getAttribute("aria-checked") === "false");

	console.log("# switch: composer height off");
	switchOf(2).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(60);
	check("height style removed", !parts().includes("height"), parts().join(","));
	check("grip unmounted", gripHost.querySelector(".ctk-grip") === null);
	check("pin variable cleared", !document.documentElement.style.getPropertyValue("--dsh-composer-pin-h"));

	console.log("# switch: search off");
	switchOf(0).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(60);
	check("find trigger gone", headerHost.querySelector(".ctk-trigger") === null);
	check("presence released", presence === 0, "presence=" + presence);
	const blocked = new window.KeyboardEvent("keydown", {
		key: "f",
		ctrlKey: true,
		bubbles: true,
		cancelable: true,
	});
	window.dispatchEvent(blocked);
	check("ctrl+f left to browser when off", blocked.defaultPrevented === false);
	check("find styles stay (inert)", parts().includes("find"));

	console.log("# switches back on");
	switchOf(0).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	switchOf(2).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	switchOf(3).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check("all parts restored", parts().length === 4, parts().join(","));
	check("trigger back", headerHost.querySelector(".ctk-trigger") !== null);
	check("grip back", gripHost.querySelector(".ctk-grip") !== null);
	const ctrlF = new window.KeyboardEvent("keydown", {
		key: "f",
		ctrlKey: true,
		bubbles: true,
		cancelable: true,
	});
	window.dispatchEvent(ctrlF);
	await tick(60);
	check("ctrl+f opens panel again", ctrlF.defaultPrevented && document.querySelector(".ctk-panel") !== null);

	const localInputBeforeGlobal = document.querySelector("body > .ctk-panel .ctk-input");
	localInputBeforeGlobal.dispatchEvent(
		new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
	);
	await tick(60);
	check("local panel closed before global search", document.querySelector("body > .ctk-panel") === null);

	console.log("# global search: DSH 0.4 searchStream");
	const openGlobal = () => {
		const event = new window.KeyboardEvent("keydown", {
			key: "f",
			ctrlKey: true,
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		});
		window.dispatchEvent(event);
		return event;
	};
	const openGlobalEvent = openGlobal();
	await tick(80);
	const streamPanel = document.querySelector("body > .ctk-panel");
	check(
		"ctrl+shift+f opens the global panel",
		openGlobalEvent.defaultPrevented && streamPanel !== null,
	);
	const streamInput = streamPanel.querySelector(".ctk-input");
	setter.call(streamInput, "只有正文");
	streamInput.dispatchEvent(new window.Event("input", { bubbles: true }));
	await tick(450);
	check(
		"searchStream request carries the query",
		streamRequests.length === 1 && streamRequests[0].request.query === "只有正文",
		JSON.stringify(streamRequests.map((call) => call.request)),
	);
	check("legacy sessions.search is not used when streaming exists", legacySearchCalled === false);
	const streamRow = streamPanel.querySelector(".ctk-row");
	check(
		"stream result shows session title and snippet",
		streamRow !== null &&
			streamRow.textContent.includes("另一个会话：发布记录") &&
			streamRow.textContent.includes("这里是只有正文里才有的词"),
		streamRow && streamRow.textContent,
	);
	check("stream hasMore hint", streamPanel.textContent.includes("还有更多结果"));
	streamRow.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(60);
	check(
		"stream result opens the session",
		openedSessions.length === 1 && openedSessions[0] === "session-2",
		JSON.stringify(openedSessions),
	);

	streamDisabled = true;
	openGlobal();
	await tick(80);
	const unavailablePanel = document.querySelector("body > .ctk-panel");
	const unavailableInput = unavailablePanel.querySelector(".ctk-input");
	setter.call(unavailableInput, "另一个会话");
	unavailableInput.dispatchEvent(new window.Event("input", { bubbles: true }));
	await tick(450);
	check(
		"unavailable stream shows title fallback notice",
		unavailablePanel.querySelector(".ctk-notice")?.textContent.includes("没有开启会话全文索引") === true,
		unavailablePanel.textContent.slice(0, 160),
	);
	const fallbackRow = unavailablePanel.querySelector(".ctk-row");
	check(
		"unavailable stream falls back to local title match",
		fallbackRow !== null && fallbackRow.textContent.includes("另一个会话"),
		fallbackRow && fallbackRow.textContent,
	);
	unavailableInput.dispatchEvent(
		new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
	);
	await tick(60);
	check("unavailable panel closed", document.querySelector("body > .ctk-panel") === null);
	streamDisabled = false;

	console.log("# global search: indexing retry and native title fallback");
	streamIndexing = true;
	const indexingRequestsBefore = streamRequests.length;
	openGlobal();
	await tick(80);
	const indexingPanel = document.querySelector("body > .ctk-panel");
	const indexingInput = indexingPanel.querySelector(".ctk-input");
	setter.call(indexingInput, "索引补全词");
	indexingInput.dispatchEvent(new window.Event("input", { bubbles: true }));
	await tick(850);
	const indexingRequests = streamRequests.slice(indexingRequestsBefore);
	check(
		"incomplete index is retried with continuation",
		indexingRequests.length >= 2 &&
			indexingRequests[indexingRequests.length - 1].request.continuation === true,
		JSON.stringify(indexingRequests.map((call) => call.request)),
	);
	const indexingRows = Array.from(indexingPanel.querySelectorAll(".ctk-row")).map((row) => row.textContent);
	check(
		"retried stream merges both rounds",
		indexingRows.some((text) => text.includes("另一个会话：发布记录")) &&
			indexingRows.some((text) => text.includes("索引补全词在补全后才出现")),
		indexingRows.join(" | "),
	);
	check(
		"native title fills a session missing from the list snapshot",
		indexingRows.some((text) => text.includes("补全后才出现的会话")),
		indexingRows.join(" | "),
	);
	indexingInput.dispatchEvent(
		new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
	);
	await tick(60);
	check("indexing panel closed", document.querySelector("body > .ctk-panel") === null);
	streamIndexing = false;

	console.log("# reset to defaults");
	switchOf(0).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	switchOf(3).dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	const resetButton = settingsHost.querySelector(".ctk-reset");
	check("reset button exists", resetButton !== null);
	resetButton.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(120);
	check(
		"reset turns every switch back on",
		Array.from(settingsHost.querySelectorAll('[role="switch"]')).every(
			(node) => node.getAttribute("aria-checked") === "true",
		),
	);
	const resetSaved = JSON.parse(window.localStorage.getItem("dsh.conversation-toolkit:v1"));
	check(
		"reset persists defaults",
		resetSaved.search === true &&
			resetSaved.fuzzy === true &&
			resetSaved.composerHeight === true &&
			resetSaved.actionsLeft === true,
		window.localStorage.getItem("dsh.conversation-toolkit:v1"),
	);
	check("reset restores feature styles", parts().includes("actions"), parts().join(","));

	headerRoot.unmount();
	gripRoot.unmount();
	settingsRoot.unmount();
	await tick(40);
	dom.window.close();

	console.log("");
	if (failures.length === 0) {
		console.log("ALL CHECKS PASSED");
		process.exit(0);
	}
	console.log("FAILURES (" + failures.length + "):");
	for (const failure of failures) console.log(" - " + failure);
	process.exit(1);
})().catch((error) => {
	console.error("TEST CRASH:", error);
	process.exit(2);
});
