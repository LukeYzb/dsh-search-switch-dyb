/**
 * 全面测试：dsh-search-switch-dyb
 *
 * 覆盖：包元数据 / 模块注册 / 三个槽位 / 四个开关与恢复默认 / 宿主配置读写与旧键迁移 /
 * 搜索（精确、多词、5 字间隔边界、节点级结果、噪声过滤、高亮数量）/ 历史翻页 /
 * 面板拖拽与键盘 / @ 模糊（子序列、多词、排序、去重、近似标记、文件行保留、开关）/
 * 规模与耗时粗测。
 *
 * 运行（jsdom）：先在 test/ 安装依赖（见 test-toolkit.js 头部），再执行
 *   node test/test-full.js（在仓库根目录或 test/ 均可）
 */
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { JSDOM } = require("jsdom");

const pluginDir = path.resolve(__dirname, "..");
const failures = [];
let checks = 0;
function check(label, condition, detail) {
	checks += 1;
	if (condition) console.log("  ok   " + label);
	else {
		failures.push(label + (detail === undefined ? "" : " :: " + detail));
		console.log("  FAIL " + label + (detail === undefined ? "" : " :: " + detail));
	}
}
const tick = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------- A. 静态
console.log("# A. 包元数据与文件");

const pkg = JSON.parse(fs.readFileSync(path.join(pluginDir, "package.json"), "utf8"));
check("name ends with -dyb", pkg.name.endsWith("-dyb"), pkg.name);
check("name matches dir", pkg.name === path.basename(pluginDir), pkg.name);
check("version is semver", /^\d+\.\d+\.\d+/.test(pkg.version), pkg.version);
check("license declared", pkg.license === "MIT", pkg.license);
check("not private", pkg.private !== true);
check("type module", pkg.type === "module");
check("dsh.bundle.patch declared", typeof pkg.dsh?.bundle?.patch === "string");
check("patch file exists", fs.existsSync(path.join(pluginDir, pkg.dsh.bundle.patch)));
check("client platform web", pkg.dsh?.client?.platform === "web");
check("client export exists", pkg.exports?.["./client"] === "./client.js");
check("client file exists", fs.existsSync(path.join(pluginDir, "client.js")));
check("index file exists", fs.existsSync(path.join(pluginDir, pkg.exports["."])));
check("license file exists", fs.existsSync(path.join(pluginDir, "LICENSE")));
check("readme exists", fs.existsSync(path.join(pluginDir, "README.md")));
check("schemastery dependency declared", Boolean(pkg.dependencies?.["@deepseek-ai/schemastery"]));
check("engines.dsh declared", typeof pkg.engines?.dsh === "string", pkg.engines?.dsh);
check("files whitelist excludes docs", !pkg.files.includes("PUBLISH.md") && !pkg.files.includes("scripts"));

const patchText = fs.readFileSync(path.join(pluginDir, "cordis.patch.yml"), "utf8");
check("patch inserts entry", /-\s*insert:/.test(patchText));
check("patch entry id", patchText.includes("id: search-switch-dyb"));
check("patch entry module", patchText.includes("name: dsh-search-switch-dyb"));

for (const locale of ["zh", "en"]) {
	const dict = JSON.parse(fs.readFileSync(path.join(pluginDir, "locale", `${locale}.json`), "utf8"));
	check(`locale ${locale} parses`, Boolean(dict.meta?.title && dict.meta?.description));
}

// 宿主半边：Config schema 可加载，四个字段都是 volatile
(async () => {
	const hostModule = await import(pathToFileURL(path.join(pluginDir, "index.js")).href);
	check("host exports apply", typeof hostModule.apply === "function");
	check("host exports Config", Boolean(hostModule.Config));
	const fields = Object.keys(hostModule.Config.dict);
	check(
		"config has four fields",
		fields.length === 4 &&
			["search", "fuzzy", "composerHeight", "actionsLeft"].every((key) => fields.includes(key)),
		fields.join(","),
	);
	check(
		"config fields are volatile",
		Object.values(hostModule.Config.dict).every((node) => node.meta?.volatile === true),
	);

	await runDomSuite();
})();

// ---------------------------------------------------------------- B..H. DOM 套件
async function runDomSuite() {
	const fixture = `<!doctype html><html><head></head><body>
		<div id="root">
			<div data-conversation-scroll>
				<div data-chat-flow>
					<div data-chat-flow-key="k1" data-chat-flow-kind="message" data-chat-turn="1">
						<div data-message-bubble><p>帮我把输入框高度调整一下</p></div>
					</div>
					<div data-chat-flow-key="k2" data-chat-flow-kind="tool" data-chat-turn="1">
						<div data-tool="Pwsh"><pre>输入框高度上限是 336px</pre></div>
					</div>
					<div data-chat-flow-key="k3" data-chat-flow-kind="message" data-chat-turn="2">
						<div hidden="until-found"><span>折叠里的输入框高度说明</span></div>
					</div>
					<div data-chat-flow-key="k4" data-chat-flow-kind="message" data-chat-turn="3">
						<div>输入框的当前高度已经够用</div>
					</div>
					<div data-chat-flow-key="k5" data-chat-flow-kind="message" data-chat-turn="4">
						<div>输入框里写了很多东西但后面只有高这一个字</div>
					</div>
					<div data-chat-flow-key="k6" data-chat-flow-kind="message" data-chat-turn="5">
						<div>输12345高</div>
					</div>
					<div data-chat-flow-key="k7" data-chat-flow-kind="message" data-chat-turn="6">
						<div>输123456高</div>
					</div>
					<div data-chat-flow-key="k8" data-chat-flow-kind="message" data-chat-turn="7">
						<div>输入框高度输入框高度</div>
					</div>
					<div data-chat-flow-key="k9" data-chat-flow-kind="message" data-chat-turn="8">
						<div><button type="button">输入框高度按钮噪声</button><span aria-hidden="true">输入框高度 aria 噪声</span></div>
					</div>
				</div>
				<div data-composer-seat><div data-input-scroll>输入框高度 输入区噪声</div></div>
			</div>
			<div data-approval-key="approval:1">
				<div><div class="mna1RW_actionRow"><button>拒绝</button></div></div>
			</div>
			<div id="header-host"></div>
			<div id="grip-host"></div>
			<div id="settings-host"></div>
		</div>
	</body></html>`;

	const dom = new JSDOM(fixture, { url: "http://localhost/", pretendToBeVisual: true });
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
	global.requestAnimationFrame = (callback) => window.setTimeout(callback, 0);
	global.localStorage = window.localStorage;

	class FakeHighlight {
		constructor(...ranges) {
			this.ranges = [...ranges];
		}
		add(range) {
			this.ranges.push(range);
		}
	}
	const highlights = new Map();
	const cssShim = {
		highlights: {
			set(key, value) {
				highlights.set(key, value);
			},
			delete(key) {
				return highlights.delete(key);
			},
			get(key) {
				return highlights.get(key);
			},
		},
	};
	Object.defineProperty(window, "CSS", { value: cssShim, configurable: true, writable: true });
	Object.defineProperty(window, "Highlight", { value: FakeHighlight, configurable: true, writable: true });
	global.CSS = cssShim;
	global.Highlight = FakeHighlight;
	window.Range.prototype.getBoundingClientRect = () => ({
		x: 0,
		y: 0,
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
		width: 0,
		height: 0,
	});

	const React = require("react");
	const ReactDOMClient = require("react-dom/client");
	const ReactDOM = require("react-dom");

	function Icon(props) {
		return React.createElement("svg", { width: props.size || 16, height: props.size || 16 });
	}
	function Switch(props) {
		return React.createElement(
			"button",
			{
				type: "button",
				role: "switch",
				"aria-checked": props.checked === true,
				"aria-label": props.label,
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

	// 宿主配置假实现
	const hostWrites = [];
	const hostValue = { search: false, fuzzy: true, composerHeight: true, actionsLeft: true };
	const configForm = {
		getSnapshot: () => ({ status: "ready", value: { ...hostValue }, writable: true, revision: 1 }),
		subscribe: () => () => {},
		set(key, value) {
			// 宿主写入是异步的：这里只记录，不改快照，才能验证「以宿主快照为准」
			hostWrites.push([key, value]);
			return Promise.resolve(true);
		},
	};
	// —— 操控开关：另一个插件（dsh-connect / ui-chat）的 Config 假实现 ——
	const connectSchema = {
		uid: 4,
		refs: {
			1: { type: "boolean", meta: { default: true, description: "在左侧栏显示渠道中心入口", volatile: true } },
			2: {
				type: "boolean",
				meta: { default: false, description: "打开面板时自动签到", volatile: false },
			},
			3: { type: "string", meta: { default: "", description: "备注" } },
			4: {
				type: "object",
				meta: { default: {} },
				dict: { showDockButton: 1, autoCheckin: 2, note: 3 },
			},
		},
	};
	const uiChatSchema = {
		uid: 3,
		refs: {
			1: { type: "boolean", meta: { default: true, description: "Display code diffs" } },
			3: { type: "object", meta: { default: {} }, dict: { showCodeDiff: 1 } },
		},
	};
	const connectWrites = [];
	let connectValue = { showDockButton: true, autoCheckin: false, note: "" };
	let connectSnapshot = null;
	const connectListeners = new Set();
	const connectForm = {
		getSnapshot() {
			if (connectSnapshot === null) {
				connectSnapshot = { status: "ready", value: connectValue, writable: true, revision: 1 };
			}
			return connectSnapshot;
		},
		subscribe(listener) {
			connectListeners.add(listener);
			return () => connectListeners.delete(listener);
		},
		set(key, value) {
			connectWrites.push([key, value]);
			connectValue = { ...connectValue, [key]: value };
			connectSnapshot = { status: "ready", value: connectValue, writable: true, revision: 1 };
			for (const listener of [...connectListeners]) listener();
			return Promise.resolve(true);
		},
	};
	const describeNamespaces = [
		{
			ns: "search-switch-dyb",
			schema: { uid: 0, refs: { 0: { type: "object", meta: { default: {} }, dict: {} } } },
			value: { ...hostValue },
		},
		{ ns: "dsh-connect", schema: connectSchema, value: connectValue },
		{ ns: "ui-chat", schema: uiChatSchema, value: { showCodeDiff: true } },
	];
	const describeFace = {
		getSnapshot: () => ({
			status: "ready",
			view: { namespaces: describeNamespaces, writable: true, hasDocument: false },
			error: null,
		}),
		subscribe: () => () => {},
		ensure: () => Promise.resolve(),
	};
	const configForms = {
		get(entryId) {
			if (entryId === "search-switch-dyb") return configForm;
			if (entryId === "dsh-connect") return connectForm;
			return undefined;
		},
		describe: () => describeFace,
	};

	// 假 @ 源
	const hostSessions = [
		{ name: "dsh-search-switch-dyb 发布讨论", section: "会话", icon: "session", value: "s1", description: "3 天前" },
		{ name: "会话内查找插件", section: "会话", icon: "session", value: "s2", description: "1 小时前" },
		{ name: "输入框高度调整", section: "会话", icon: "session", value: "s3", description: "昨天" },
	];
	const hostFiles = [{ name: "src/", section: "文件", icon: "folder", value: "f1" }];
	const referenceSource = {
		trigger: "@",
		name: "reference",
		async candidates(_session, request) {
			const query = String(request.query ?? "").toLowerCase();
			const hits = hostSessions.filter((row) => query === "" || row.name.toLowerCase().includes(query));
			return [...hostFiles, ...hits];
		},
	};
	const inputTriggers = {
		live: { sources: [referenceSource], controllers: { values: new Map() } },
		registerSource() {
			return () => {};
		},
	};

	console.log("# B. 模块与槽位");
	let captured = null;
	window.__ModuleLoader__ = { load: (registration) => (captured = registration) };
	// client.js 是 ESM（包里 type: module），用动态 import 载入
	await import(pathToFileURL(path.join(pluginDir, "client.js")).href);
	check("loader.load called", captured !== null);
	check("registration id equals package name", captured.id === pkg.name, captured.id);

	const plugin = captured.factory((specifier) => {
		if (specifier === "react") return React;
		if (specifier === "react-dom") return ReactDOM;
		if (specifier === "@deepseek-ai/dsh-client-ui-primitives") return primitives;
		throw new Error("unexpected require: " + specifier);
	});
	check("factory returns apply", typeof plugin.apply === "function");
	check("inject declares slots+locale", plugin.inject.includes("slots") && plugin.inject.includes("locale"));

	const dictionaries = {};
	const slots = {};
	// 假 sessions / uiWorkspace：全局搜索用
	const openedSessions = [];
	const searchCalls = [];
	let pendingSearchResolve = null;
	let searchDisabled = false;
	const eventListeners = new Set();
	let eventEntries = null;
	const sessionEventSource = {
		getSnapshot() {
			const entries = eventEntries === null ? [] : eventEntries;
			return {
				entries,
				hasMore: false,
				revision: 1,
				change: { kind: "replace", entries },
			};
		},
		subscribe(listener) {
			eventListeners.add(listener);
			return () => {
				eventListeners.delete(listener);
			};
		},
	};
	const sessionsFake = {
		list: {
			getSnapshot: () => ({
				ids: ["session-1", "session-2"],
				byId: {
					"session-1": { displayTitle: "当前会话（测试）" },
					"session-2": { displayTitle: "另一个会话：发布记录" },
				},
				phase: "ready",
				projectionsBySession: {},
			}),
			subscribe: () => () => {},
		},
		search(query, signal) {
			searchCalls.push({ query, signal });
			if (searchDisabled === true) {
				return Promise.resolve({
					ok: false,
					error: {
						code: "gateway/internal",
						message:
							'session search failed: SessionQueryError: session search is disabled: this deployment configures the session-query index with openAt "never"',
					},
				});
			}
			return new Promise((resolve) => {
				pendingSearchResolve = resolve;
			});
		},
		binding(sessionId) {
			if (sessionId !== "session-1") return undefined;
			return { sessionId, eventSource: sessionEventSource };
		},
	};
	const uiWorkspaceFake = {
		openSession(sessionId) {
			openedSessions.push(sessionId);
		},
	};
	const ctx = {
		inject(deps, callback) {
			return callback({
				inputTriggers,
				configForms,
				sessions: sessionsFake,
				uiWorkspace: uiWorkspaceFake,
				effect(fn) {
					const disposer = fn();
					return typeof disposer === "function" ? disposer : () => {};
				},
			});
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
			bind() {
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

	// 先让宿主配置里 search 关掉，验证「以宿主为准」
	plugin.apply(ctx);

	check("zh dictionary registered", Boolean(dictionaries.zh?.["settings.title"]));
	check("en dictionary registered", Boolean(dictionaries.en?.["settings.title"]));
	const zhKeys = Object.keys(dictionaries.zh ?? {}).sort();
	const enKeys = Object.keys(dictionaries.en ?? {}).sort();
	const missingInZh = enKeys.filter((key) => !(key in (dictionaries.zh ?? {})));
	const missingInEn = zhKeys.filter((key) => !(key in (dictionaries.en ?? {})));
	check(
		"zh/en dictionaries mirror each other's keys",
		missingInZh.length === 0 && missingInEn.length === 0,
		"missingInZh=" + missingInZh.join(",") + " missingInEn=" + missingInEn.join(","),
	);
	check(
		"zh dictionary has the new search labels (no English fallback)",
		["scope.label", "scope.directory", "scope.content", "scope.all", "flag.label", "flag.case", "flag.word", "flag.regex", "recent.title", "recent.clear", "regex.invalid", "global.flagsNote", "global.regexNote"].every(
			(key) => typeof dictionaries.zh?.[key] === "string" && dictionaries.zh[key] !== key,
		),
	);
	check("nav label zh", dictionaries.zh?.["settings.nav"] === "搜索和布局", dictionaries.zh?.["settings.nav"]);
	check("nav label en", dictionaries.en?.["settings.nav"] === "Search & Layout", dictionaries.en?.["settings.nav"]);
	check("header slot", Boolean(slots["conversation.session.header.utilities"]));
	check("composer overlay slot", Boolean(slots["conversation.input.overlay"]));
	check("settings section slot", Boolean(slots["settings.section"]));
	check("settings section icon slot", Boolean(slots["settings.section.icon"]));
	check("settings row no longer in general", !slots["settings.general.item"]);
	check(
		"header entry id namespaced",
		slots["conversation.session.header.utilities"].config.id === "search-switch-dyb.find",
		slots["conversation.session.header.utilities"].config.id,
	);
	const parts = () =>
		Array.from(document.querySelectorAll('style[data-plugin="dsh-search-switch-dyb"]')).map(
			(tag) => tag.dataset.part,
		);
	check("four style parts", parts().length === 4, parts().join(","));
	check("host config was written once (migration)", hostWrites.length >= 1, JSON.stringify(hostWrites));

	const t = (key) => (dictionaries.zh[key] === undefined ? key : dictionaries.zh[key]);

	console.log("# C. 设置行");
	const settingsHost = document.getElementById("settings-host");
	const settingsRoot = ReactDOMClient.createRoot(settingsHost);
	settingsRoot.render(React.createElement(slots["settings.section"].component, { t }));
	await tick(120);
	const row = settingsHost.querySelector(".ctk-settings");
	check("row rendered", row !== null);
	check("row title", row.querySelector(".ctk-title").textContent === "搜索和布局");
	const switches = () => Array.from(settingsHost.querySelectorAll('[role="switch"]'));
	check("four switches", switches().length === 4, "count=" + switches().length);
	check(
		"labels and order",
		Array.from(row.querySelectorAll(".ctk-itemLabel"))
			.map((node) => node.textContent)
			.join("|") === "搜索当前会话|模糊匹配|拖动调整输入框高度|确认按钮靠左",
	);
	check("host config wins: search off", switches()[0].getAttribute("aria-checked") === "false");
	check("reset button present", settingsHost.querySelector(".ctk-reset") !== null);

	console.log("# D. 开关矩阵");
	const headerHost = document.getElementById("header-host");
	const headerRoot = ReactDOMClient.createRoot(headerHost);
	const headerInject = slots["conversation.session.header.utilities"].config.inject();
	let presence = 0;
	let historyLoaded = 0;
	let loadOlderGate = null;
	let growingPages = 0;
	let growingText = "";
	const inputActions = {
		async loadOlder() {
			historyLoaded += 1;
			if (loadOlderGate !== null) {
				await loadOlderGate;
				return;
			}
			if (growingPages > 0) {
				growingPages -= 1;
				const flow = document.querySelector("[data-chat-flow]");
				const added = document.createElement("div");
				added.setAttribute("data-chat-flow-key", "k-grow-" + historyLoaded);
				added.setAttribute("data-chat-flow-kind", "message");
				added.setAttribute("data-chat-turn", "0");
				added.textContent = growingText;
				flow.prepend(added);
				return;
			}
			if (historyLoaded > 1) return;
			const flow = document.querySelector("[data-chat-flow]");
			const added = document.createElement("div");
			added.setAttribute("data-chat-flow-key", "k-history");
			added.setAttribute("data-chat-flow-kind", "message");
			added.setAttribute("data-chat-turn", "0");
			added.textContent = "很久以前的历史专用词记录";
			flow.prepend(added);
		},
	};
	headerRoot.render(
		React.createElement(slots["conversation.session.header.utilities"].component, {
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
	await tick(100);
	check("search off hides trigger", headerHost.querySelector(".ctk-trigger") === null);
	check("search off releases presence", presence === 0, "presence=" + presence);
	check("composer grip rendered", gripHost.querySelector(".ctk-grip") !== null);

	// 打开搜索（第一个开关），其余保持默认
	switches()[0].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(120);
	check("trigger back after enabling search", headerHost.querySelector(".ctk-trigger") !== null);
	check("presence tracked", presence === 1, "presence=" + presence);

	console.log("# E. 搜索：精确 / 多词 / 节点级");
	headerHost.querySelector(".ctk-trigger").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	const panel = document.querySelector("body > .ctk-panel");
	check("panel portaled", panel !== null);
	const input = panel.querySelector(".ctk-input");
	check("input focused", document.activeElement === input);
	const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
	const type = (value) => {
		setter.call(input, value);
		input.dispatchEvent(new window.Event("input", { bubbles: true }));
	};
	const rows = () => panel.querySelectorAll(".ctk-row");

	type("输入框高度");
	await tick(320);
	check("exact rows (k1,k2,k3,k8 + near k4)", rows().length === 5, "rows=" + rows().length);
	check("count label", panel.querySelector(".ctk-count").textContent === "1/5", panel.querySelector(".ctk-count").textContent);
	check(
		"turn groups follow 1-based turns with fuzzy near results sorted in",
		Array.from(panel.querySelectorAll(".ctk-group"))
			.map((node) => node.textContent)
			.join("|") === "第 1 轮|第 2 轮|第 3 轮|第 7 轮",
		Array.from(panel.querySelectorAll(".ctk-group"))
			.map((node) => node.textContent)
			.join("|"),
	);
	check(
		"noise excluded (composer/button/aria)",
		Array.from(rows()).every(
			(row) =>
				!row.textContent.includes("输入区噪声") &&
				!row.textContent.includes("按钮噪声") &&
				!row.textContent.includes("aria 噪声"),
		),
	);
	check(
		"node-level result for k8",
		Array.from(rows()).filter((row) => row.textContent.includes("输入框高度输入框高度")).length === 1,
	);
	check("near row tagged", Array.from(rows()).some((row) => row.textContent.includes("近似")));
	check("far-gap node (k5) excluded", !Array.from(rows()).some((row) => row.textContent.includes("这一个字")));
	check("gap=6 node (k7) excluded", !Array.from(rows()).some((row) => row.textContent.includes("123456")));
	const allHighlight = highlights.get("dsh-search-switch-dyb");
	check(
		// k8 的两次出现首尾相接，会被并成一段，所以是 3 + 1 + 1 = 5
		"highlight ranges cover every occurrence",
		allHighlight !== undefined && allHighlight.ranges.length === 5,
		allHighlight && allHighlight.ranges.length,
	);
	check("current highlight set", highlights.get("dsh-search-switch-dyb-current") !== undefined);

	console.log("# F. 搜索：5 字间隔边界与多词");
	type("输高");
	await tick(320);
	const gapRows = rows();
	check("boundary rows (k1,k2,k3,k4,k6,k8)", gapRows.length === 6, "rows=" + gapRows.length);
	check("gap=5 included", Array.from(gapRows).some((row) => row.textContent.includes("12345")));
	type("输入框 高度");
	await tick(320);
	check("multi-word rows", rows().length === 5, "rows=" + rows().length);

	console.log("# G. 搜索：导航 / 折叠展开 / 关闭");
	type("输入框高度");
	await tick(320);
	input.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
	await tick(60);
	check("enter advances", panel.querySelector(".ctk-count").textContent === "2/5");
	input.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true }));
	await tick(60);
	check("shift+enter goes back", panel.querySelector(".ctk-count").textContent === "1/5");
	let revealed = 0;
	const folded = document.querySelector('[hidden="until-found"]');
	folded.addEventListener("beforematch", () => {
		revealed += 1;
	});
	rows()[2].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(120);
	check("folded match reveals container", revealed === 1, "revealed=" + revealed);

	console.log("# H. 历史翻页");
	type("历史专用词");
	await tick(1600);
	check("auto paging called loadOlder", historyLoaded >= 1, "calls=" + historyLoaded);
	check("paging found the older message", rows().length === 1, "rows=" + rows().length);
	check("paging footer hidden once results exist", panel.querySelector(".ctk-more") === null);

	input.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	await tick(80);
	check("escape closes panel", document.querySelector(".ctk-panel") === null);
	check("highlights cleared on close", highlights.size === 0, "size=" + highlights.size);

	console.log("# I. 面板拖拽与键盘");
	headerHost.querySelector(".ctk-trigger").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	const panel2 = document.querySelector("body > .ctk-panel");
	const grip = panel2.querySelector(".ctk-sizegrip");
	const startHeight = parseInt(panel2.style.height, 10);
	check("panel height within bounds", startHeight >= 140 && startHeight <= 720, String(startHeight));
	grip.dispatchEvent(
		new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientY: 300 }),
	);
	grip.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientY: 340 }));
	await tick(40);
	check("drag down grows panel", parseInt(panel2.style.height, 10) === startHeight + 40, panel2.style.height);
	grip.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientY: 100 }));
	await tick(40);
	check("drag clamps at minimum", parseInt(panel2.style.height, 10) === 140, panel2.style.height);
	grip.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientY: 100 }));
	await tick(40);
	check(
		"drag persists clamped height",
		window.localStorage.getItem("dsh.conversation-toolkit:find-height") === "140",
		window.localStorage.getItem("dsh.conversation-toolkit:find-height"),
	);
	grip.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
	await tick(40);
	check("arrow down grows", parseInt(panel2.style.height, 10) === 164, panel2.style.height);
	grip.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	await tick(40);
	check("escape on grip resets height", parseInt(panel2.style.height, 10) === 320, panel2.style.height);
	check(
		"reset height persisted",
		window.localStorage.getItem("dsh.conversation-toolkit:find-height") === "320",
		window.localStorage.getItem("dsh.conversation-toolkit:find-height"),
	);

	console.log("# I2. 搜索面板：双击横条折叠 / 还原（正文不触发）");
	const panelBox = () => document.querySelector("body > .ctk-panel");
	const panelHeight = () => Number.parseInt(panelBox().style.height, 10);
	panelBox().dispatchEvent(new window.MouseEvent("dblclick", { bubbles: true }));
	await tick(60);
	check("double-click on the panel body does not toggle", panelHeight() === 320, String(panelHeight()));
	const panelGrip = panelBox().querySelector(".ctk-sizegrip");
	const tapGrip = () => {
		panelGrip.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientY: 200 }));
		panelGrip.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientY: 200 }));
	};
	tapGrip();
	tapGrip();
	await tick(60);
	check("panel grip double-tap collapses to the minimum", panelHeight() === 140, String(panelHeight()));
	check(
		"panel collapsed flag stored",
		window.localStorage.getItem("dsh.conversation-toolkit:find-collapsed") === "140",
		window.localStorage.getItem("dsh.conversation-toolkit:find-collapsed"),
	);
	tapGrip();
	tapGrip();
	await tick(60);
	check("panel grip double-tap restores the previous height", panelHeight() === 320, String(panelHeight()));
	check(
		"panel collapsed flag cleared",
		window.localStorage.getItem("dsh.conversation-toolkit:find-collapsed") === null,
	);

	console.log("# J. 输入框高度功能");
	const composerGrip = gripHost.querySelector(".ctk-grip");
	check("composer grip is a separator", composerGrip.getAttribute("role") === "separator");
	composerGrip.dispatchEvent(
		new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientY: 300 }),
	);
	composerGrip.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientY: 200 }));
	await tick(40);
	const pinned = document.documentElement.style.getPropertyValue("--dsh-composer-pin-h");
	check("drag up pins composer height", /^\d+px$/.test(pinned), pinned);
	composerGrip.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientY: 200 }));
	await tick(40);
	check(
		"composer height persisted",
		window.localStorage.getItem("dsh.composer-resize:height") === pinned.replace("px", ""),
		window.localStorage.getItem("dsh.composer-resize:height"),
	);
	composerGrip.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	await tick(40);
	check("composer pin cleared", document.documentElement.style.getPropertyValue("--dsh-composer-pin-h") === "");
	switches()[2].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check("composer switch off unmounts grip", gripHost.querySelector(".ctk-grip") === null);
	check("composer switch off removes styles", !parts().includes("height"), parts().join(","));
	switches()[2].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check("composer switch on restores grip", gripHost.querySelector(".ctk-grip") !== null);

	console.log("# J2. 双击横条折叠 / 再双击还原（正文双击不触发）");
	const gripNow = () => gripHost.querySelector(".ctk-grip");
	const pinOf = () => document.documentElement.style.getPropertyValue("--dsh-composer-pin-h");
	const composerScroll = document.querySelector("[data-input-scroll]");
	const dblclick = (node) => node.dispatchEvent(new window.MouseEvent("dblclick", { bubbles: true }));
	const gripTap = () => {
		gripNow().dispatchEvent(
			new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientY: 300 }),
		);
		gripNow().dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientY: 300 }));
	};
	const gripDoubleTap = () => {
		gripTap();
		gripTap();
	};
	const collapsedStored = () => window.localStorage.getItem("dsh.composer-resize:collapsed");
	const collapsedPin = () => collapsedStored() + "px";

	check("starts with no pin", pinOf() === "", pinOf());
	dblclick(composerScroll);
	await tick(60);
	check("double-click in the composer body does not toggle", pinOf() === "", pinOf());

	gripDoubleTap();
	await tick(60);
	check(
		"double-tap the grip collapses to three lines",
		collapsedStored() !== null && pinOf() === collapsedPin() && Number.parseInt(pinOf(), 10) < 120,
		pinOf() + " / stored=" + collapsedStored(),
	);
	check(
		"previous state remembered as auto",
		window.localStorage.getItem("dsh.composer-resize:expand") === "auto",
		window.localStorage.getItem("dsh.composer-resize:expand"),
	);
	gripDoubleTap();
	await tick(60);
	check("double-tap again restores auto", pinOf() === "", pinOf());
	check("collapsed flag cleared", window.localStorage.getItem("dsh.composer-resize:collapsed") === null);

	// 先钉一个高度，再折叠 / 还原，必须回到那个高度
	gripNow().dispatchEvent(
		new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientY: 300 }),
	);
	gripNow().dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientY: 200 }));
	gripNow().dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientY: 200 }));
	await tick(60);
	const pinnedHeight = pinOf();
	check("pinned before collapsing", /^\d+px$/.test(pinnedHeight), pinnedHeight);
	gripDoubleTap();
	await tick(60);
	check("collapse overrides the pin", pinOf() === collapsedPin(), pinOf());
	gripDoubleTap();
	await tick(60);
	check("restore returns the pinned height", pinOf() === pinnedHeight, pinOf());

	// 按钮上的双击不触发（本来就不在横条上）
	const fakeSend = document.createElement("button");
	fakeSend.type = "button";
	fakeSend.textContent = "发送";
	composerScroll.parentElement.appendChild(fakeSend);
	const beforeButtonClick = pinOf();
	dblclick(fakeSend);
	await tick(40);
	check("double-click on a button does not toggle", pinOf() === beforeButtonClick, pinOf());
	fakeSend.remove();

	// 拖动之后折叠标记必须被清掉
	gripDoubleTap();
	await tick(40);
	gripNow().dispatchEvent(
		new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientY: 300 }),
	);
	gripNow().dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientY: 260 }));
	gripNow().dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientY: 260 }));
	await tick(40);
	check("dragging clears the collapsed flag", window.localStorage.getItem("dsh.composer-resize:collapsed") === null);

	// 折叠态往上拖：第一下不能先跳，要跟着指针走
	gripDoubleTap();
	await tick(60);
	const floor = Number.parseInt(collapsedPin(), 10);
	gripNow().dispatchEvent(
		new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientY: 300 }),
	);
	gripNow().dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientY: 290 }));
	await tick(40);
	check(
		"drag from collapsed tracks the pointer (no jump)",
		Number.parseInt(pinOf(), 10) === floor + 10,
		pinOf() + " (floor=" + floor + ")",
	);
	gripNow().dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientY: 290 }));
	await tick(40);
	check(
		"release keeps the released height",
		Number.parseInt(pinOf(), 10) === floor + 10,
		pinOf(),
	);
	check("collapsed flag cleared by the drag", window.localStorage.getItem("dsh.composer-resize:collapsed") === null);

	// 折叠态单击横条：不切换
	gripDoubleTap();
	await tick(60);
	gripTap();
	await tick(40);
	check("single tap on the grip keeps the collapsed height", pinOf() === collapsedPin(), pinOf());

	console.log("# K. 确认按钮靠左");
	const actionsCss = document.querySelector('style[data-part="actions"]')?.textContent ?? "";
	check("approval anchor", actionsCss.includes("[data-approval-key]"));
	check("question anchor", actionsCss.includes("[data-question-key] footer:has("));
	check("plan review anchor", actionsCss.includes("[data-plan-review-key]"));
	switches()[3].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check("actions off removes styles", !parts().includes("actions"), parts().join(","));
	switches()[3].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check("actions on restores styles", parts().includes("actions"), parts().join(","));

	console.log("# L. @ 模糊");
	const ask = async (query) => {
		const list = await referenceSource.candidates(
			{ sessionId: "s" },
			{ query, quoted: false, drilled: false, position: "inline", signal: new AbortController().signal },
		);
		return list;
	};
	check("reference source wrapped", referenceSource.candidates.__ctkFuzzy === true);
	let caught = await ask("swtch");
	check("subsequence hits session", caught.some((row) => row.value === "s1"), caught.map((row) => row.value).join(","));
	check("file rows survive", caught.some((row) => row.value === "f1"));
	check("unrelated session excluded", !caught.some((row) => row.value === "s2"));
	const marked = caught.find((row) => row.value === "s1");
	check(
		"near row description marked",
		typeof marked?.description === "string" && marked.description.startsWith("近似"),
		marked?.description,
	);
	caught = await ask("查找 插件");
	check("multi-word hits session", caught.some((row) => row.value === "s2"));
	caught = await ask("高度");
	check("substring hit ranks first among sessions", caught.filter((row) => row.icon === "session")[0]?.value === "s3", caught.map((row) => row.value).join(","));
	const before = caught.length;
	caught = await ask("高度");
	check("dedupe across calls", caught.length === before);
	switches()[1].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	caught = await ask("swtch");
	check("switch off returns host-only rows", !caught.some((row) => row.value === "s1"), caught.map((row) => row.value).join(","));
	switches()[1].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	caught = await ask("swtch");
	check("switch on restores fuzzy", caught.some((row) => row.value === "s1"));

	console.log("# M. 宿主配置写入");
	check(
		"toggles write to host config",
		hostWrites.some(([key, value]) => key === "fuzzy" && value === false),
		JSON.stringify(hostWrites.slice(-6)),
	);

	console.log("# N. 恢复默认");
	switchToOff(0);
	switchToOff(2);
	await tick(80);
	settingsHost.querySelector(".ctk-reset").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(120);
	check("reset turns all on", switches().every((node) => node.getAttribute("aria-checked") === "true"));
	const saved = JSON.parse(window.localStorage.getItem("dsh.conversation-toolkit:v1"));
	check(
		"reset persists defaults",
		saved.search && saved.fuzzy && saved.composerHeight && saved.actionsLeft,
		window.localStorage.getItem("dsh.conversation-toolkit:v1"),
	);
	check(
		"reset writes host defaults",
		["search", "fuzzy", "composerHeight", "actionsLeft"].every((key) =>
			hostWrites.some(([written, value]) => written === key && value === true),
		),
		JSON.stringify(hostWrites.slice(-4)),
	);
	check("reset restores feature styles", parts().length === 4, parts().join(","));

	function switchToOff(index) {
		if (switches()[index].getAttribute("aria-checked") === "true") {
			switches()[index].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
		}
	}

	console.log("# O. 规模与耗时");
	const flow = document.querySelector("[data-chat-flow]");
	for (let index = 0; index < 300; index += 1) {
		const node = document.createElement("div");
		node.setAttribute("data-chat-flow-key", "bulk-" + index);
		node.setAttribute("data-chat-flow-kind", "message");
		node.textContent = `批量消息 ${index} 内容里包含关键词${index % 7 === 0 ? "批量关键词" : "普通文本"}`;
		flow.appendChild(node);
	}
	const started = Date.now();
	type("批量关键词");
	await tick(400);
	const elapsed = Date.now() - started;
	check("bulk search returns rows", rows().length > 0, "rows=" + rows().length);
	check("bulk search stays responsive", elapsed < 1500, elapsed + "ms");

	console.log("# P. 旧键迁移");
	// 用一个全新的模块实例（import 带查询串）读 localStorage，验证 fuzzyReference -> fuzzy；
	// 这个实例不给 configForms，避免宿主快照覆盖迁移结果
	window.localStorage.setItem(
		"dsh.conversation-toolkit:v1",
		JSON.stringify({ fuzzyReference: false, search: true, composerHeight: true, actionsLeft: true }),
	);
	const captured2 = { registration: null };
	window.__ModuleLoader__ = { load: (registration) => (captured2.registration = registration) };
	await import(pathToFileURL(path.join(pluginDir, "client.js")).href + "?migration=" + Date.now());
	check("second module instance registered", captured2.registration !== null);
	const plugin2 = captured2.registration.factory((specifier) => {
		if (specifier === "react") return React;
		if (specifier === "react-dom") return ReactDOM;
		if (specifier === "@deepseek-ai/dsh-client-ui-primitives") return primitives;
		throw new Error("unexpected require: " + specifier);
	});
	const slots2 = {};
	plugin2.apply({
		inject: (_deps, callback) => callback({ inputTriggers, effect: (fn) => fn() }),
		effect: (fn) => fn(),
		locale: { register: () => () => {}, bind: () => () => "" },
		slots: {
			inject: (_name, factory) => factory(),
			register: (config, component) => {
				slots2[config.name] = { config, component };
				return () => {};
			},
		},
	});
	const host2 = document.createElement("div");
	document.body.appendChild(host2);
	const root2 = ReactDOMClient.createRoot(host2);
	root2.render(React.createElement(slots2["settings.section"].component, { t }));
	await tick(120);
	const secondSwitch = host2.querySelectorAll('[role="switch"]')[1];
	check(
		"legacy fuzzyReference migrates to fuzzy",
		secondSwitch !== undefined && secondSwitch.getAttribute("aria-checked") === "false",
		secondSwitch && secondSwitch.getAttribute("aria-checked"),
	);
	root2.unmount();
	host2.remove();

	console.log("# T. 搜索中… 与全局搜索");
	const setInputValue = (node, value) => {
		const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
		setter.call(node, value);
		node.dispatchEvent(new window.Event("input", { bubbles: true }));
	};

	window.dispatchEvent(
		new window.KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true, cancelable: true }),
	);
	await tick(80);
	const localPanel = document.querySelector("body > .ctk-panel");
	check("ctrl+f opens the panel", localPanel !== null);
	check(
		"local mode chip",
		localPanel.querySelector(".ctk-mode")?.textContent === "当前会话",
		localPanel.querySelector(".ctk-mode")?.textContent,
	);
	const localInput = localPanel.querySelector(".ctk-input");
	setInputValue(localInput, "输入框高度");
	await tick(30);
	check("searching row appears during the debounce", localPanel.querySelector(".ctk-searching") !== null);
	await tick(320);
	check("searching row goes away after the scan", localPanel.querySelector(".ctk-searching") === null);
	check(
		"local results still render",
		localPanel.querySelectorAll(".ctk-row").length > 0,
		"rows=" + localPanel.querySelectorAll(".ctk-row").length,
	);

	// 0 结果触发历史翻页时，也要一直显示「搜索中…」
	let releaseGate = () => {};
	loadOlderGate = new Promise((resolve) => {
		releaseGate = resolve;
	});
	const beforeLoads = historyLoaded;
	setInputValue(localInput, "绝对不存在的词");
	await tick(600);
	check("paging started for the empty query", historyLoaded > beforeLoads, "loads=" + historyLoaded);
	check("searching row during history paging", localPanel.querySelector(".ctk-searching") !== null);
	releaseGate();
	loadOlderGate = null;
	await tick(500);
	check("searching row gone after paging", localPanel.querySelector(".ctk-searching") === null);

	localInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	await tick(60);
	check("local panel closed", document.querySelector("body > .ctk-panel") === null);

	window.dispatchEvent(
		new window.KeyboardEvent("keydown", {
			key: "f",
			ctrlKey: true,
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		}),
	);
	await tick(80);
	const globalPanel = document.querySelector("body > .ctk-panel");
	check("ctrl+shift+f opens the panel", globalPanel !== null);
	check(
		"global mode chip",
		globalPanel.querySelector(".ctk-mode")?.textContent === "全部会话",
		globalPanel.querySelector(".ctk-mode")?.textContent,
	);
	const globalInput = globalPanel.querySelector(".ctk-input");
	setInputValue(globalInput, "发布记录");
	await tick(60);
	check("searching row shows before the global request", globalPanel.querySelector(".ctk-searching") !== null);
	const pendingRows = Array.from(globalPanel.querySelectorAll(".ctk-list > *"));
	check(
		"title matches show immediately while the host search is pending",
		globalPanel.querySelectorAll(".ctk-row").length === 1 &&
			globalPanel.querySelector(".ctk-row").textContent.includes("另一个会话"),
		"rows=" + globalPanel.querySelectorAll(".ctk-row").length,
	);
	check(
		"searching row is still the last row while waiting",
		pendingRows.length > 0 && pendingRows[pendingRows.length - 1].classList.contains("ctk-searching"),
		"last=" + (pendingRows.length > 0 ? pendingRows[pendingRows.length - 1].className : "none"),
	);
	await tick(320);
	check(
		"host search called once with the query",
		searchCalls.length === 1 && searchCalls[0].query === "发布记录",
		JSON.stringify(searchCalls.map((call) => call.query)),
	);
	pendingSearchResolve({
		ok: true,
		value: {
			items: [{ sessionId: "session-2", snippet: "另一条消息里提到 发布记录 这个词" }],
			hasMore: true,
		},
	});
	await tick(80);
	const globalRow = globalPanel.querySelector(".ctk-row");
	check(
		"global row shows the session title",
		globalRow !== null && globalRow.textContent.includes("另一个会话"),
		globalRow && globalRow.textContent,
	);
	check("searching row gone after the global result", globalPanel.querySelector(".ctk-searching") === null);
	check("more-results hint", globalPanel.textContent.includes("还有更多结果"));
	globalRow.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(40);
	check("clicking a result opens that session", openedSessions[0] === "session-2", JSON.stringify(openedSessions));

	window.dispatchEvent(
		new window.KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true, cancelable: true }),
	);
	await tick(80);
	const reopened = document.querySelector("body > .ctk-panel");
	check(
		"ctrl+f switches back to local mode",
		reopened !== null && reopened.querySelector(".ctk-mode").textContent === "当前会话",
		reopened && reopened.querySelector(".ctk-mode").textContent,
	);
	reopened.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	await tick(40);

	// 宿主全文索引被关闭（openAt: never）：给出可读提示，并退回按标题匹配
	searchDisabled = true;
	window.dispatchEvent(
		new window.KeyboardEvent("keydown", {
			key: "f",
			ctrlKey: true,
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		}),
	);
	await tick(80);
	const disabledPanel = document.querySelector("body > .ctk-panel");
	const disabledInput = disabledPanel.querySelector(".ctk-input");
	setInputValue(disabledInput, "发布记录");
	await tick(520);
	check(
		"disabled index shows a friendly notice",
		disabledPanel.textContent.includes("没有开启会话全文索引"),
		disabledPanel.textContent.slice(0, 120),
	);
	check("raw host error is not shown", !disabledPanel.textContent.includes("SessionQueryError"));
	const titleRow = disabledPanel.querySelector(".ctk-row");
	check(
		"title fallback lists the matching chat",
		titleRow !== null && titleRow.textContent.includes("另一个会话"),
		titleRow && titleRow.textContent,
	);
	disabledPanel.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	await tick(40);
	searchDisabled = false;

	console.log("# U. 本地搜索：翻一页就出一批结果");
	window.dispatchEvent(
		new window.KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true, cancelable: true }),
	);
	await tick(80);
	const pagingPanel = document.querySelector("body > .ctk-panel");
	const pagingInput = pagingPanel.querySelector(".ctk-input");
	growingPages = 3;
	growingText = "更早的一页里有 分批专用词 记录";
	const loadsBefore = historyLoaded;
	setInputValue(pagingInput, "分批专用词");
	await tick(900);
	const pagingRows = pagingPanel.querySelectorAll(".ctk-row");
	check("first matching page renders without waiting for the rest", pagingRows.length === 1, "rows=" + pagingRows.length);
	check(
		"paging stopped after the page that matched",
		historyLoaded === loadsBefore + 1,
		"loads=" + (historyLoaded - loadsBefore),
	);
	check("searching row is gone once results are in", pagingPanel.querySelector(".ctk-searching") === null);
	growingPages = 0;
	pagingPanel.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	await tick(40);

	console.log("# V. 操控开关（+ / 候选 / 折叠 / 模糊 / 已添加）");
	const pinSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
	const typePin = (input, value) => {
		pinSetter.call(input, value);
		input.dispatchEvent(new window.Event("input", { bubbles: true }));
	};
	const pickerEl = () => settingsHost.querySelector(".ctk-picker");
	const pickRows = () => Array.from(settingsHost.querySelectorAll(".ctk-pick"));
	const pickByLabel = (text) => pickRows().find((row) => row.textContent.includes(text));

	check("pins: + button present", settingsHost.querySelector(".ctk-add") !== null);
	settingsHost.querySelector(".ctk-add").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check("pins: picker opens", pickerEl() !== null);
	const pickInput = pickerEl().querySelector(".ctk-pickerInput");
	check("pins: input has no placeholder", pickInput.getAttribute("placeholder") === null, pickInput.getAttribute("placeholder"));
	check("pins: existing-list header", pickerEl().textContent.includes("已有插件开关"));
	check(
		"pins: count shows all",
		pickerEl().querySelector(".ctk-pickerCount").textContent.includes("匹配 3 / 共 3"),
		pickerEl().querySelector(".ctk-pickerCount").textContent,
	);
	check(
		"pins: candidates come from other plugins only",
		pickRows().length === 3,
		pickRows()
			.map((row) => row.textContent)
			.join(" | "),
	);
	check("pins: labels use descriptions", pickRows().some((row) => row.textContent.includes("在左侧栏显示渠道中心入口")));
	check("pins: non-boolean field excluded", !pickerEl().textContent.includes("备注"));
	check("pins: own entry excluded", !pickerEl().textContent.includes("搜索当前会话"));
	check("pins: non-volatile is tagged", pickerEl().textContent.includes("需重载插件生效"));

	typePin(pickInput, "渠中");
	await tick(60);
	check(
		"pins: fuzzy subsequence filter",
		pickRows().length === 1 && pickRows()[0].textContent.includes("在左侧栏显示渠道中心入口"),
		"rows=" + pickRows().length,
	);
	typePin(pickInput, "面板");
	await tick(60);
	check("pins: description filter", pickRows().length === 1 && pickRows()[0].textContent.includes("自动签到"));
	typePin(pickInput, "showDock");
	await tick(60);
	check("pins: key filter", pickRows().length === 1 && pickRows()[0].textContent.includes("在左侧栏显示渠道中心入口"));
	typePin(pickInput, "");
	await tick(60);
	check("pins: empty query lists all", pickRows().length === 3);

	pickerEl().querySelector(".ctk-pickerToggle").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(60);
	check("pins: collapsible hides the list", pickerEl().querySelector(".ctk-pickerBody") === null);
	check(
		"pins: collapsed state saved",
		window.localStorage.getItem("dsh.conversation-toolkit:pins-collapsed") === "1",
	);
	pickerEl().querySelector(".ctk-pickerToggle").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(60);
	check("pins: expandable again", pickerEl().querySelector(".ctk-pickerBody") !== null);

	pickByLabel("在左侧栏显示渠道中心入口").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check(
		"pins: persisted to localStorage",
		(window.localStorage.getItem("dsh.conversation-toolkit:pins") ?? "").includes("showDockButton"),
		window.localStorage.getItem("dsh.conversation-toolkit:pins"),
	);
	check(
		"pins: added section appears",
		settingsHost.querySelector(".ctk-pins") !== null && settingsHost.textContent.includes("已添加的开关"),
	);
	{
		const actions = settingsHost.querySelector(".ctk-actions");
		const pinsBlock = settingsHost.querySelector(".ctk-pins");
		check(
			"pins: reset sits above the added switches",
			actions !== null &&
				pinsBlock !== null &&
				(actions.compareDocumentPosition(pinsBlock) & window.Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
		);
	}
	const pinRow = settingsHost.querySelector(".ctk-pin");
	check(
		"pins: pinned row shows label + source",
		pinRow !== null &&
			pinRow.textContent.includes("在左侧栏显示渠道中心入口") &&
			pinRow.textContent.includes("来自 dsh-connect"),
		pinRow && pinRow.textContent,
	);
	check(
		"pins: pinned switch follows source value",
		pinRow.querySelector('[role="switch"]').getAttribute("aria-checked") === "true",
	);
	check("pins: picked row marked added", pickByLabel("在左侧栏显示渠道中心入口").disabled === true);

	pinRow.querySelector('[role="switch"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check(
		"pins: toggling writes the source config",
		connectWrites.some(([key, value]) => key === "showDockButton" && value === false),
		JSON.stringify(connectWrites),
	);
	check(
		"pins: switch follows the source snapshot",
		settingsHost.querySelector('.ctk-pin [role="switch"]').getAttribute("aria-checked") === "false",
	);

	settingsHost.querySelector(".ctk-pinRemove").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check("pins: removed row", settingsHost.querySelector(".ctk-pin") === null);
	check(
		"pins: removal persisted",
		(window.localStorage.getItem("dsh.conversation-toolkit:pins") ?? "").trim() === "[]",
		window.localStorage.getItem("dsh.conversation-toolkit:pins"),
	);

	typePin(pickerEl().querySelector(".ctk-pickerInput"), "");
	await tick(60);
	pickByLabel("在左侧栏显示渠道中心入口").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	settingsRoot.unmount();
	const remounted = ReactDOMClient.createRoot(settingsHost);
	remounted.render(React.createElement(slots["settings.section"].component, { t }));
	await tick(120);
	check(
		"pins: restored from localStorage after remount",
		settingsHost.querySelector(".ctk-pin") !== null && settingsHost.textContent.includes("已添加的开关"),
	);
	remounted.unmount();
	await tick(40);

	const en = (key) => (dictionaries.en[key] === undefined ? key : dictionaries.en[key]);
	const enRoot = ReactDOMClient.createRoot(settingsHost);
	enRoot.render(React.createElement(slots["settings.section"].component, { t: en }));
	await tick(100);
	settingsHost.querySelector(".ctk-add").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	check("pins: English header", settingsHost.textContent.includes("Existing plugin switches"));
	check("pins: English pinned section", settingsHost.textContent.includes("Added switches"));
	enRoot.unmount();
	await tick(40);

	console.log("# W. 搜索范围 / 匹配选项 / 最近搜索");
	window.localStorage.removeItem("dsh.conversation-toolkit:find-recent");
	window.localStorage.removeItem("dsh.conversation-toolkit:find-flags");
	const openFind = async (shift) => {
		window.dispatchEvent(
			new window.KeyboardEvent("keydown", {
				key: "f",
				ctrlKey: true,
				shiftKey: shift === true,
				bubbles: true,
				cancelable: true,
			}),
		);
		await tick(80);
		return document.querySelector("body > .ctk-panel");
	};
	const closeFind = async (current) => {
		current.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		await tick(40);
	};
	const flagButton = (current, label) =>
		Array.from(current.querySelectorAll(".ctk-flag")).find((node) => node.getAttribute("aria-label") === label);
	const scopeButton = (current, label) =>
		Array.from(current.querySelectorAll(".ctk-seg")).find((node) => node.textContent === label);
	const click = (node) => node.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	let findPanel = await openFind(false);
	check("search: scope buttons present", findPanel.querySelectorAll(".ctk-seg").length === 3);
	check(
		"search: session default scope is content",
		findPanel.querySelector(".ctk-seg[data-active='true']")?.textContent === "会话内容",
		findPanel.querySelector(".ctk-seg[data-active='true']")?.textContent,
	);
	check("search: three match option buttons", findPanel.querySelectorAll(".ctk-flag").length === 3);
	let findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "PX");
	await tick(420);
	const pxCaseRows = findPanel.querySelectorAll(".ctk-row").length;
	check("search: case-insensitive by default (PX hits px)", pxCaseRows > 0, "rows=" + pxCaseRows);
	click(flagButton(findPanel, "区分大小写"));
	await tick(420);
	check(
		"case sensitive: PX misses lowercase px",
		findPanel.querySelectorAll(".ctk-row").length === 0,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	click(flagButton(findPanel, "区分大小写"));
	await tick(420);
	check(
		"case insensitive: PX matches again",
		findPanel.querySelectorAll(".ctk-row").length > 0,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	setInputValue(findPanel.querySelector(".ctk-input"), "px");
	await tick(420);
	const pxRows = findPanel.querySelectorAll(".ctk-row").length;
	click(flagButton(findPanel, "整词匹配"));
	await tick(420);
	check(
		"whole word: px inside 336px is excluded",
		pxRows > 0 && findPanel.querySelectorAll(".ctk-row").length === 0,
		"before=" + pxRows + " after=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	setInputValue(findPanel.querySelector(".ctk-input"), "输入框高度");
	await tick(420);
	check(
		"whole word: Chinese terms still match",
		findPanel.querySelectorAll(".ctk-row").length > 0,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	click(flagButton(findPanel, "整词匹配"));
	await tick(420);
	click(flagButton(findPanel, "正则表达式"));
	setInputValue(findPanel.querySelector(".ctk-input"), "\\d+px");
	await tick(420);
	check(
		"regex: \\d+px matches",
		findPanel.querySelectorAll(".ctk-row").length > 0,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	setInputValue(findPanel.querySelector(".ctk-input"), "[");
	await tick(420);
	check(
		"regex: invalid pattern shows a message",
		findPanel.textContent.includes("正则表达式有误") && findPanel.querySelectorAll(".ctk-row").length === 0,
	);
	click(flagButton(findPanel, "正则表达式"));
	await tick(420);
	setInputValue(findPanel.querySelector(".ctk-input"), "输入框高度");
	await tick(420);
	findPanel
		.querySelector(".ctk-input")
		.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
	await tick(80);
	await closeFind(findPanel);
	const storedRecent = JSON.parse(window.localStorage.getItem("dsh.conversation-toolkit:find-recent") ?? "[]");
	check("recent: query stored after navigating and closing", storedRecent.includes("输入框高度"), JSON.stringify(storedRecent));
	findPanel = await openFind(false);
	check(
		"recent: shown when the query is empty",
		findPanel.querySelector(".ctk-recent") !== null && findPanel.textContent.includes("最近搜索"),
	);
	const recentItem = Array.from(findPanel.querySelectorAll(".ctk-recentItem")).find(
		(node) => node.textContent === "输入框高度",
	);
	check("recent: item present", recentItem !== undefined);
	if (recentItem !== undefined) click(recentItem);
	await tick(420);
	check(
		"recent: clicking fills the findInput and searches",
		findPanel.querySelector(".ctk-input").value === "输入框高度" && findPanel.querySelectorAll(".ctk-row").length > 0,
		"value=" + findPanel.querySelector(".ctk-input").value,
	);
	await closeFind(findPanel);
	findPanel = await openFind(false);
	check("recent: persisted across reopen", findPanel.querySelector(".ctk-recentItem") !== null);
	click(findPanel.querySelector(".ctk-recentClear"));
	await tick(60);
	check(
		"recent: clear empties the list",
		findPanel.querySelector(".ctk-recent") === null &&
			window.localStorage.getItem("dsh.conversation-toolkit:find-recent") === "[]",
		window.localStorage.getItem("dsh.conversation-toolkit:find-recent"),
	);
	await closeFind(findPanel);

	findPanel = await openFind(true);
	check(
		"search: global default scope is all",
		findPanel.querySelector(".ctk-seg[data-active='true']")?.textContent === "会话全部",
		findPanel.querySelector(".ctk-seg[data-active='true']")?.textContent,
	);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "发布记录");
	await tick(420);
	check(
		"scope all: title row shows while the host search is pending",
		findPanel.querySelectorAll(".ctk-row").length === 1 && findPanel.textContent.includes("另一个会话"),
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	const callsAfterAll = searchCalls.length;
	check("scope all: host search was called", callsAfterAll >= 1, "calls=" + callsAfterAll);
	click(scopeButton(findPanel, "会话目录"));
	await tick(420);
	check(
		"scope directory: title match shown, no searching row",
		findPanel.querySelectorAll(".ctk-row").length === 1 && findPanel.querySelector(".ctk-searching") === null,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	check("scope directory: host search not called", searchCalls.length === callsAfterAll, "calls=" + searchCalls.length);
	click(scopeButton(findPanel, "会话内容"));
	await tick(420);
	check(
		"scope content: title matches hidden while waiting",
		findPanel.querySelectorAll(".ctk-row").length === 0 && findPanel.querySelector(".ctk-searching") !== null,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	check("scope content: host search called again", searchCalls.length === callsAfterAll + 1, "calls=" + searchCalls.length);
	if (typeof pendingSearchResolve === "function") {
		pendingSearchResolve({
			ok: true,
			value: { items: [{ sessionId: "session-2", snippet: "另一条消息里提到 发布记录 这个词" }], hasMore: false },
		});
	}
	await tick(100);
	check(
		"scope content: host row shown without title fallback",
		findPanel.querySelectorAll(".ctk-row").length === 1 &&
			findPanel.textContent.includes("另一条消息里提到") &&
			!findPanel.textContent.includes("标题匹配"),
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	click(scopeButton(findPanel, "会话全部"));
	await tick(420);
	check(
		"scope all: title row returns immediately",
		findPanel.querySelectorAll(".ctk-row").length === 1 &&
			findPanel.textContent.includes("另一个会话") &&
			findPanel.querySelector(".ctk-searching") !== null,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	if (typeof pendingSearchResolve === "function") {
		pendingSearchResolve({
			ok: true,
			value: { items: [{ sessionId: "session-2", snippet: "另一条消息里提到 发布记录 这个词" }], hasMore: false },
		});
	}
	await tick(100);
	check(
		"scope all: host row deduplicates the title row",
		findPanel.querySelectorAll(".ctk-row").length === 1 && !findPanel.textContent.includes("标题匹配"),
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	click(scopeButton(findPanel, "会话目录"));
	await tick(120);
	click(flagButton(findPanel, "正则表达式"));
	setInputValue(findPanel.querySelector(".ctk-input"), "另一个.*发布");
	await tick(420);
	check(
		"regex + directory: matches a chat title",
		findPanel.querySelectorAll(".ctk-row").length === 1 && findPanel.textContent.includes("另一个会话"),
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	click(flagButton(findPanel, "正则表达式"));
	await tick(120);
	await closeFind(findPanel);

	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "会话（测试）");
	await tick(420);
	check(
		"session scope content: current title is not searched",
		findPanel.querySelectorAll(".ctk-row").length === 0,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	click(scopeButton(findPanel, "会话目录"));
	await tick(420);
	check(
		"session scope directory: matches the current chat title",
		findPanel.querySelectorAll(".ctk-row").length === 1 && findPanel.textContent.includes("当前会话（测试）"),
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	click(scopeButton(findPanel, "会话全部"));
	await tick(420);
	check(
		"session scope all: current chat title row included",
		findPanel.querySelectorAll(".ctk-row").length === 1,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	await closeFind(findPanel);

	findPanel = await openFind(false);
	click(flagButton(findPanel, "整词匹配"));
	await tick(80);
	check(
		"flags: toggling persists to localStorage",
		(window.localStorage.getItem("dsh.conversation-toolkit:find-flags") ?? "").includes('"wholeWord":true'),
		window.localStorage.getItem("dsh.conversation-toolkit:find-flags"),
	);
	await closeFind(findPanel);
	findPanel = await openFind(false);
	check(
		"flags: restored after reopen",
		flagButton(findPanel, "整词匹配")?.getAttribute("aria-pressed") === "true",
		flagButton(findPanel, "整词匹配")?.getAttribute("aria-pressed"),
	);
	click(flagButton(findPanel, "整词匹配"));
	await tick(60);
	await closeFind(findPanel);

	console.log("# X. 快捷键开关 / 全局键盘导航 / 整段对话与来源角色");
	findPanel = await openFind(false);
	window.dispatchEvent(
		new window.KeyboardEvent("keydown", { key: "f", ctrlKey: true, bubbles: true, cancelable: true }),
	);
	await tick(80);
	check("same shortcut closes the open panel", document.querySelector("body > .ctk-panel") === null);

	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "输入框高度");
	await tick(320);
	window.dispatchEvent(
		new window.KeyboardEvent("keydown", {
			key: "f",
			ctrlKey: true,
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		}),
	);
	await tick(120);
	findPanel = document.querySelector("body > .ctk-panel");
	check(
		"other shortcut switches mode and keeps the query",
		findPanel !== null &&
			findPanel.querySelector(".ctk-mode").textContent === "全部会话" &&
			findPanel.querySelector(".ctk-input").value === "输入框高度",
		findPanel &&
			findPanel.querySelector(".ctk-mode").textContent +
				" / " +
				findPanel.querySelector(".ctk-input").value,
	);
	window.dispatchEvent(
		new window.KeyboardEvent("keydown", {
			key: "f",
			ctrlKey: true,
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		}),
	);
	await tick(80);
	check("same global shortcut closes the panel", document.querySelector("body > .ctk-panel") === null);

	findPanel = await openFind(true);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "发布记录");
	await tick(420);
	if (typeof pendingSearchResolve === "function") {
		pendingSearchResolve({
			ok: true,
			value: {
				items: [
					{ sessionId: "session-1", snippet: "发布记录 第一条" },
					{ sessionId: "session-2", snippet: "发布记录 第二条" },
				],
				hasMore: false,
			},
		});
	}
	await tick(100);
	const navRows = () => findPanel.querySelectorAll(".ctk-row");
	check("global: two host rows", navRows().length === 2, "rows=" + navRows().length);
	check(
		"global: count shows n/m",
		findPanel.querySelector(".ctk-count").textContent === "1/2",
		findPanel.querySelector(".ctk-count").textContent,
	);
	findInput = findPanel.querySelector(".ctk-input");
	findInput.dispatchEvent(
		new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }),
	);
	await tick(60);
	check(
		"global: arrow down moves selection",
		findPanel.querySelector(".ctk-count").textContent === "2/2" &&
			navRows()[1].getAttribute("data-current") === "true" &&
			navRows()[0].getAttribute("data-current") === "false",
		findPanel.querySelector(".ctk-count").textContent,
	);
	findInput.dispatchEvent(
		new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
	);
	await tick(80);
	check(
		"global: enter opens the selected session",
		openedSessions[openedSessions.length - 1] === "session-2",
		openedSessions.join(","),
	);

	eventEntries = [
		{ type: "event", event: { type: "turn/start", seq: 1, time: 1, data: { turn: 1 } } },
		{
			type: "event",
			event: {
				type: "user/message",
				seq: 2,
				time: 2,
				data: {
					id: "ev-1",
					role: "user",
					source: { kind: "user" },
					content: [{ type: "text", text: "用户整段专用词" }],
				},
			},
		},
		{
			type: "event",
			event: {
				type: "assistant/message",
				seq: 3,
				time: 3,
				data: {
					turn: 1,
					step: 0,
					message: {
						id: "ev-2",
						role: "assistant",
						source: { kind: "model", provider: "p", model: "m" },
						content: [
							{ type: "reasoning", text: "推理整段专用词" },
							{ type: "text", text: "助手整段专用词" },
						],
					},
					stream: [],
				},
			},
		},
		{
			type: "event",
			event: {
				type: "tool/call",
				seq: 4,
				time: 4,
				data: {
					turn: 1,
					step: 0,
					callId: "call-1",
					name: "Pwsh",
					arguments: '{"cmd":"整段专用词"}',
				},
			},
		},
		{
			type: "event",
			event: {
				type: "tool/result",
				seq: 5,
				time: 5,
				data: {
					turn: 1,
					step: 0,
					message: {
						id: "ev-3",
						role: "tool",
						source: { kind: "tool", callId: "call-1" },
						toolCallId: "call-1",
						content: [{ type: "text", text: "工具输出整段专用词" }],
					},
					error: null,
				},
			},
		},
		{ type: "event", event: { type: "turn/start", seq: 6, time: 6, data: { turn: 2 } } },
		{
			type: "event",
			event: {
				type: "user/message",
				seq: 7,
				time: 7,
				data: {
					id: "ev-4",
					role: "user",
					source: { kind: "user" },
					content: [{ type: "text", text: "第二轮 整段专用词" }],
				},
			},
		},
	];
	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	check("roles: filter buttons present", findPanel.querySelectorAll(".ctk-role").length === 7);
	setInputValue(findInput, "整段专用词");
	await tick(520);
	check(
		"events: whole conversation searched",
		findPanel.querySelectorAll(".ctk-row").length === 6,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	check(
		"events: grouped by turn",
		findPanel.querySelectorAll(".ctk-group").length === 2 &&
			findPanel.textContent.includes("第 1 轮") &&
			findPanel.textContent.includes("第 2 轮"),
		"groups=" + findPanel.querySelectorAll(".ctk-group").length,
	);
	check(
		"events: role labels cover reasoning and tools",
		findPanel.textContent.includes("推理") &&
			findPanel.textContent.includes("工具调用") &&
			findPanel.textContent.includes("工具结果"),
	);
	const roleButton = (label) =>
		Array.from(findPanel.querySelectorAll(".ctk-role")).find((node) => node.textContent === label);
	click(roleButton("推理"));
	await tick(420);
	check(
		"roles: reasoning narrows results",
		findPanel.querySelectorAll(".ctk-row").length === 1 &&
			findPanel.textContent.includes("推理整段专用词"),
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	click(roleButton("工具结果"));
	await tick(420);
	check(
		"roles: tool result narrows results",
		findPanel.querySelectorAll(".ctk-row").length === 1 &&
			findPanel.textContent.includes("工具输出整段专用词"),
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	click(roleButton("全部"));
	await tick(420);
	check(
		"roles: all restores every row",
		findPanel.querySelectorAll(".ctk-row").length === 6,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	eventEntries = [
		...eventEntries,
		{
			type: "event",
			event: {
				type: "assistant/message",
				seq: 8,
				time: 8,
				data: {
					turn: 2,
					step: 0,
					message: {
						id: "ev-5",
						role: "assistant",
						source: { kind: "model", provider: "p", model: "m" },
						content: [{ type: "text", text: "订阅推送 整段专用词" }],
					},
					stream: [],
				},
			},
		},
	];
	for (const listener of [...eventListeners]) listener();
	await tick(360);
	check(
		"events: event window subscription refreshes results",
		findPanel.querySelectorAll(".ctk-row").length === 7,
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	await closeFind(findPanel);
	eventEntries = null;
	for (const listener of [...eventListeners]) listener();
	await tick(80);

	console.log("# X2. DOM 回退下的来源角色");
	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "输入框高度");
	await tick(420);
	click(roleButton("工具调用"));
	await tick(420);
	check(
		"dom fallback: tool call filter returns the tool card",
		findPanel.querySelectorAll(".ctk-row").length === 1 && findPanel.textContent.includes("336px"),
		"rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	await closeFind(findPanel);

	console.log("# Y. 第 21 条事件命中的延迟锚点");
	const lazyRow = document.createElement("div");
	lazyRow.setAttribute("data-chat-flow-key", "k-lazy");
	lazyRow.setAttribute("data-chat-flow-kind", "message");
	lazyRow.setAttribute("data-chat-turn", "2");
	lazyRow.textContent = "懒锚专用词";
	const lazyFlow = document.querySelector("[data-chat-flow]");
	lazyFlow.appendChild(lazyRow);
	eventEntries = [
		{ type: "event", event: { type: "turn/start", seq: 1, time: 1, data: { turn: 1 } } },
		...Array.from({ length: 20 }, (_, index) => ({
			type: "event",
			event: {
				type: "user/message",
				seq: 2 + index,
				time: 2 + index,
				data: {
					id: "lazy-user-" + index,
					role: "user",
					source: { kind: "user" },
					content: [{ type: "text", text: "懒锚专用词" }],
				},
			},
		})),
		{ type: "event", event: { type: "turn/start", seq: 22, time: 22, data: { turn: 2 } } },
		{
			type: "event",
			event: {
				type: "assistant/message",
				seq: 23,
				time: 23,
				data: {
					turn: 2,
					step: 0,
					message: {
						id: "lazy-assistant",
						role: "assistant",
						source: { kind: "model", provider: "p", model: "m" },
						content: [{ type: "text", text: "懒锚专用词" }],
					},
					stream: [],
				},
			},
		},
	];
	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "懒锚专用词");
	await tick(520);
	const lazyRows = findPanel.querySelectorAll(".ctk-row");
	check("events: 21st result present", lazyRows.length === 21, "rows=" + lazyRows.length);
	lazyRows[20].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	const lazyCurrent = highlights.get("dsh-search-switch-dyb-current");
	check(
		"events: 21st result anchors lazily",
		lazyCurrent !== undefined && lazyCurrent.ranges.length > 0,
		lazyCurrent && lazyCurrent.ranges.length,
	);
	await closeFind(findPanel);
	eventEntries = null;
	for (const listener of [...eventListeners]) listener();
	lazyRow.remove();
	await tick(80);

	console.log("# Y2. 新宿主 DOM：事件命中重新锚定");

	const anchorRows = document.createElement("div");
	anchorRows.innerHTML = `
		<div data-chat-flow-key="anchor-assistant" data-chat-flow-kind="assistant-step" data-chat-group-part="response" data-chat-turn="42">
			<div><p>新宿主锚点词 正文</p></div>
		</div>
		<div data-chat-flow-key="anchor-reasoning" data-chat-flow-kind="assistant-step" data-chat-group-part="reasoning" data-chat-turn="42" data-turn-process-member="true" hidden="until-found">
			<div role="button" tabindex="0" data-disclosure-row="true" data-disclosure-header="true">
				<div><span>新宿主锚点词 推理</span></div>
			</div>
		</div>
		<div data-chat-flow-key="anchor-tool" data-chat-flow-kind="tool-call" data-chat-turn="42" data-turn-process-member="true">
			<div data-chat-call-id="anchor-call">
				<div role="button" tabindex="0" data-disclosure-row="true" data-disclosure-header="true">
					<span>新宿主锚点词 工具调用</span>
				</div>
				<div><span>新宿主锚点词 工具结果</span></div>
			</div>
		</div>
		<div data-chat-flow-key="anchor-context" data-chat-flow-kind="context" data-chat-turn="42" data-turn-process-member="true">
			<div role="button" tabindex="0" data-disclosure-row="true" data-disclosure-header="true">
				<span>新宿主锚点词 上下文</span>
			</div>
		</div>
	`;
	document.querySelector("[data-chat-flow]").appendChild(anchorRows);
	let anchorFoldRevealed = 0;
	anchorRows
		.querySelector('[data-chat-flow-key="anchor-reasoning"]')
		.addEventListener("beforematch", () => {
			anchorFoldRevealed += 1;
		});
	eventEntries = [
		{
			type: "event",
			event: {
				type: "assistant/message",
				seq: 1,
				time: 1,
				data: {
					turn: 42,
					step: 0,
					message: {
						id: "anchor-assistant",
						role: "assistant",
						source: { kind: "model", provider: "p", model: "m" },
						content: [
							{ type: "text", text: "新宿主锚点词 正文" },
							{ type: "reasoning", text: "新宿主锚点词 推理" },
						],
					},
					stream: [],
				},
			},
		},
		{
			type: "event",
			event: {
				type: "tool/call",
				seq: 2,
				time: 2,
				data: {
					turn: 42,
					step: 0,
					callId: "anchor-call",
					name: "Pwsh",
					arguments: '{"cmd":"新宿主锚点词 工具调用"}',
				},
			},
		},
		{
			type: "event",
			event: {
				type: "tool/result",
				seq: 3,
				time: 3,
				data: {
					turn: 42,
					step: 0,
					message: {
						id: "anchor-result",
						role: "tool",
						source: { kind: "tool", callId: "anchor-call" },
						toolCallId: "anchor-call",
						content: [{ type: "text", text: "新宿主锚点词 工具结果" }],
					},
					error: null,
				},
			},
		},
		{
			type: "event",
			event: {
				type: "developer/message",
				seq: 4,
				time: 4,
				data: {
					turn: 42,
					message: {
						role: "developer",
						content: [{ type: "text", text: "新宿主锚点词 上下文" }],
					},
				},
			},
		},
	];
	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "新宿主锚点词");
	await tick(520);
	const anchorMatchRows = [...findPanel.querySelectorAll(".ctk-row")];
	check(
		"new DOM: all event roles are searchable",
		anchorMatchRows.length === 5,
		"rows=" + anchorMatchRows.length,
	);
	for (const term of ["正文", "推理", "工具调用", "工具结果", "上下文"]) {
		const targetRow = anchorMatchRows.find((row) => row.textContent.includes(term));
		targetRow.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
		await tick(80);
		const currentHighlight = highlights.get("dsh-search-switch-dyb-current");
		check(
			"new DOM: " + term + " result anchors",
			currentHighlight !== undefined && currentHighlight.ranges.length > 0,
			currentHighlight && currentHighlight.ranges.length,
		);
	}
	check("new DOM: reasoning disclosure is revealed", anchorFoldRevealed === 1, "revealed=" + anchorFoldRevealed);
	await closeFind(findPanel);
	eventEntries = null;
	for (const listener of [...eventListeners]) listener();
	anchorRows.remove();
	await tick(80);

	console.log("# Z. Ctrl/Cmd+点击引用文本搜索");
	const findFlagsKey = "dsh.conversation-toolkit:find-flags";
	const savedFindFlags = window.localStorage.getItem(findFlagsKey);
	window.localStorage.setItem(
		findFlagsKey,
		JSON.stringify({ caseSensitive: false, wholeWord: true, regex: true }),
	);
	const quoteHost = document.createElement("span");
	quoteHost.setAttribute("data-composer-quote", "");
	quoteHost.setAttribute("contenteditable", "false");
	const quotePreview = document.createElement("span");
	quotePreview.setAttribute("data-quote-preview", "");
	const quoteRemove = document.createElement("button");
	quoteRemove.type = "button";
	quoteRemove.textContent = "移除";
	const quoteText = document.createElement("span");
	quoteText.setAttribute("data-quote-preview-text", "");
	quoteText.textContent = "输入框高度";
	quotePreview.appendChild(quoteRemove);
	quotePreview.appendChild(quoteText);
	quoteHost.appendChild(quotePreview);
	document.querySelector("[data-composer-seat]").appendChild(quoteHost);

	quoteText.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
	await tick(80);
	check("quote: plain click does not open search", document.querySelector("body > .ctk-panel") === null);

	const quoteCtrlClick = new window.MouseEvent("click", {
		bubbles: true,
		cancelable: true,
		ctrlKey: true,
	});
	quoteText.dispatchEvent(quoteCtrlClick);
	await tick(80);
	findPanel = document.querySelector("body > .ctk-panel");
	findInput = findPanel === null ? null : findPanel.querySelector(".ctk-input");
	check("quote: ctrl+click opens search", findPanel !== null);
	check(
		"quote: input is replaced with the quoted text",
		findInput !== null && findInput.value === "输入框高度",
		findInput === null ? "no panel" : findInput.value,
	);
	check(
		"quote: ctrl+click event is consumed",
		quoteCtrlClick.defaultPrevented === true,
		String(quoteCtrlClick.defaultPrevented),
	);
	check(
		"quote: current-session mode",
		findPanel !== null && findPanel.querySelector(".ctk-mode").textContent === "当前会话",
		findPanel === null ? "no panel" : findPanel.querySelector(".ctk-mode").textContent,
	);
	check(
		"quote: scope falls back to content",
		findPanel !== null &&
			findPanel.querySelector(".ctk-seg[data-active='true']")?.textContent === "会话内容",
		findPanel === null
			? "no panel"
			: findPanel.querySelector(".ctk-seg[data-active='true']")?.textContent,
	);
	check(
		"quote: role filter falls back to all",
		findPanel !== null &&
			findPanel.querySelector(".ctk-role[data-active='true']")?.textContent === "全部",
		findPanel === null
			? "no panel"
			: findPanel.querySelector(".ctk-role[data-active='true']")?.textContent,
	);
	check(
		"quote: regex and whole-word flags are cleared",
		findPanel !== null &&
			flagButton(findPanel, "正则表达式")?.getAttribute("aria-pressed") === "false" &&
			flagButton(findPanel, "整词匹配")?.getAttribute("aria-pressed") === "false",
		findPanel === null ? "no panel" : "flags still active",
	);
	await tick(420);
	check(
		"quote: search runs with the quoted text",
		findPanel !== null && findPanel.querySelectorAll(".ctk-row").length > 0,
		findPanel === null ? "no panel" : "rows=" + findPanel.querySelectorAll(".ctk-row").length,
	);
	check(
		"quote: input is focused and selected",
		findInput !== null &&
			document.activeElement === findInput &&
			findInput.selectionStart === 0 &&
			findInput.selectionEnd === findInput.value.length,
		findInput === null ? "no panel" : "focus=" + (document.activeElement === findInput),
	);
	await closeFind(findPanel);

	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "发布记录");
	await tick(80);
	quoteText.dispatchEvent(
		new window.MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }),
	);
	await tick(120);
	check(
		"quote: open session panel replaces its query in place",
		document.querySelector("body > .ctk-panel") === findPanel &&
			findPanel.querySelector(".ctk-input").value === "输入框高度",
		findPanel.querySelector(".ctk-input").value,
	);
	await closeFind(findPanel);

	findPanel = await openFind(true);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "发布记录");
	await tick(80);
	quoteText.dispatchEvent(
		new window.MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true }),
	);
	await tick(120);
	check(
		"quote: cmd+click switches global back to the session",
		document.querySelector("body > .ctk-panel") === findPanel &&
			findPanel.querySelector(".ctk-mode").textContent === "当前会话" &&
			findPanel.querySelector(".ctk-input").value === "输入框高度",
		findPanel.querySelector(".ctk-mode").textContent +
			" / " +
			findPanel.querySelector(".ctk-input").value,
	);
	await closeFind(findPanel);

	quoteRemove.dispatchEvent(
		new window.MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }),
	);
	await tick(80);
	check("quote: ctrl+click on remove button does not open search", document.querySelector("body > .ctk-panel") === null);

	const summaryQuote = document.createElement("span");
	summaryQuote.setAttribute("data-composer-quote", "");
	const summaryPreview = document.createElement("span");
	summaryPreview.setAttribute("data-quote-preview", "");
	const summaryText = document.createElement("span");
	summaryText.setAttribute("data-quote-preview-text", "");
	summaryText.innerHTML = "<span>摘要</span><span>正文</span>";
	summaryPreview.appendChild(summaryText);
	summaryQuote.appendChild(summaryPreview);
	document.querySelector("[data-composer-seat]").appendChild(summaryQuote);
	summaryText.dispatchEvent(
		new window.MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }),
	);
	await tick(80);
	check("quote: summary-only quote is ignored", document.querySelector("body > .ctk-panel") === null);
	quoteHost.remove();
	summaryQuote.remove();
	if (savedFindFlags === null) window.localStorage.removeItem(findFlagsKey);
	else window.localStorage.setItem(findFlagsKey, savedFindFlags);

	console.log("# Z2. 富文本助手消息的跨节点锚点");
	const richDecoy = document.createElement("div");
	richDecoy.setAttribute("data-chat-flow-key", "rich-decoy");
	richDecoy.setAttribute("data-chat-flow-kind", "assistant-step");
	richDecoy.setAttribute("data-chat-group-part", "response");
	richDecoy.setAttribute("data-chat-turn", "88");
	richDecoy.innerHTML = "<p>完全不同的正文，仅用于同轮同角色的定位歧义测试。</p>";
	document.querySelector("[data-chat-flow]").appendChild(richDecoy);
	const richRow = document.createElement("div");
	richRow.setAttribute("data-chat-flow-key", "rich-assistant");
	richRow.setAttribute("data-chat-flow-kind", "assistant-step");
	richRow.setAttribute("data-chat-group-part", "response");
	richRow.setAttribute("data-chat-turn", "88");
	richRow.innerHTML =
		"<p>关于你之前提到的 <strong>console-hm 问题记录</strong>，以及 <code>data-chat-flow-kind</code> 的说明。</p>" +
		"<p>允许新宿主 DOM 的推理与上下文。</p>";
	document.querySelector("[data-chat-flow]").appendChild(richRow);
	eventEntries = [
		{
			type: "event",
			event: {
				type: "assistant/message",
				seq: 1,
				time: 1,
				data: {
					turn: 88,
					step: 0,
					message: {
						id: "rich-assistant",
						role: "assistant",
						source: { kind: "model", provider: "p", model: "m" },
						content: [
							{
								type: "text",
								text:
									"关于你之前提到的 console-hm 问题记录，以及 data-chat-flow-kind 的说明。" +
									"允许新宿主 DOM 的推理与上下文。",
							},
						],
					},
					stream: [],
				},
			},
		},
	];
	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "的 console-hm 问题记录");
	await tick(520);
	const richRows = [...findPanel.querySelectorAll(".ctk-row")];
	check("rich: event result appears", richRows.length === 1, "rows=" + richRows.length);
	if (richRows.length > 0) richRows[0].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	const richCurrent = highlights.get("dsh-search-switch-dyb-current");
	const richAnchored = richCurrent !== undefined && richCurrent.ranges.length > 0;
	check("rich: multi-node result anchors", richAnchored, richCurrent ? "ranges=" + richCurrent.ranges.length : "no highlight");
	const rowKeyOfRange = (range) => {
		const node = range.startContainer;
		const element = node.nodeType === window.Node.TEXT_NODE ? node.parentElement : node;
		return element === null ? null : element.closest("[data-chat-flow-key]")?.getAttribute("data-chat-flow-key");
	};
	const richTargetKey =
		richAnchored && richCurrent.ranges[0] !== undefined
			? rowKeyOfRange(richCurrent.ranges[0])
			: null;
	check(
		"rich: target row is the one containing the query",
		richTargetKey === "rich-assistant",
		"target=" + String(richTargetKey),
	);
	if (richAnchored) {
		const richJoined = richCurrent.ranges.map((range) => range.toString()).join("");
		check(
			"rich: every query token is highlighted",
			richJoined.includes("console-hm") && richJoined.includes("问题记录") && richJoined.includes("的"),
			richJoined,
		);
	} else {
		check("rich: every query token is highlighted", false, "no anchor");
	}
	await closeFind(findPanel);
	eventEntries = null;
	for (const listener of [...eventListeners]) listener();
	richRow.remove();
	richDecoy.remove();
	await tick(80);

	console.log("# Z3. 行内节点拆开单词的跨节点锚点");
	const splitRow = document.createElement("div");
	splitRow.setAttribute("data-chat-flow-key", "split-assistant");
	splitRow.setAttribute("data-chat-flow-kind", "assistant-step");
	splitRow.setAttribute("data-chat-group-part", "response");
	splitRow.setAttribute("data-chat-turn", "89");
	splitRow.innerHTML =
		"<p>关于 的 <strong>console-</strong><em>hm</em> <span>问题记录</span>，以及尾部。</p>";
	document.querySelector("[data-chat-flow]").appendChild(splitRow);
	eventEntries = [
		{
			type: "event",
			event: {
				type: "assistant/message",
				seq: 2,
				time: 2,
				data: {
					turn: 89,
					step: 0,
					message: {
						id: "split-assistant",
						role: "assistant",
						source: { kind: "model", provider: "p", model: "m" },
						content: [{ type: "text", text: "关于 的 console-hm 问题记录，以及尾部。" }],
					},
					stream: [],
				},
			},
		},
	];
	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "的 console-hm 问题记录");
	await tick(520);
	const splitRows = [...findPanel.querySelectorAll(".ctk-row")];
	check("split: event result appears", splitRows.length === 1, "rows=" + splitRows.length);
	if (splitRows.length > 0) splitRows[0].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	await tick(80);
	const splitCurrent = highlights.get("dsh-search-switch-dyb-current");
	const splitAnchored = splitCurrent !== undefined && splitCurrent.ranges.length > 0;
	check("split: split-word result anchors", splitAnchored, splitCurrent ? "ranges=" + splitCurrent.ranges.length : "no highlight");
	const splitTargetKey =
		splitAnchored && splitCurrent.ranges[0] !== undefined
			? rowKeyOfRange(splitCurrent.ranges[0])
			: null;
	check(
		"split: target row is correct",
		splitTargetKey === "split-assistant",
		"target=" + String(splitTargetKey),
	);
	if (splitAnchored) {
		const splitJoined = splitCurrent.ranges.map((range) => range.toString()).join("");
		check(
			"split: every query token is highlighted",
			splitJoined.includes("console-hm") && splitJoined.includes("问题记录") && splitJoined.includes("的"),
			splitJoined,
		);
	} else {
		check("split: every query token is highlighted", false, "no anchor");
	}
	await closeFind(findPanel);
	eventEntries = null;
	for (const listener of [...eventListeners]) listener();
	splitRow.remove();
	await tick(80);

	console.log("# Z4. 折叠推理结果的点击展开与锚点");
	const reasoningTurn = 91;
	const makeReasoningRow = (flowKey, nodeKey) => {
		const row = document.createElement("div");
		row.setAttribute("data-chat-flow-key", flowKey);
		row.setAttribute("data-chat-node-key", nodeKey);
		row.setAttribute("data-chat-flow-kind", "assistant-step");
		row.setAttribute("data-chat-group-part", "reasoning");
		row.setAttribute("data-chat-turn", String(reasoningTurn));
		const root = document.createElement("div");
		root.setAttribute("data-variant", "think");
		const header = document.createElement("div");
		header.setAttribute("data-disclosure-row", "true");
		header.setAttribute("role", "button");
		header.setAttribute("aria-expanded", "false");
		root.appendChild(header);
		row.appendChild(root);
		document.querySelector("[data-chat-flow]").appendChild(row);
		return { row, root, header };
	};
	const targetReasoning = makeReasoningRow("reasoning-target", "14:assistant-step91:0");
	targetReasoning.header.textContent = "思考：先看当前结构。";
	let targetReasoningOpened = 0;
	targetReasoning.header.addEventListener("click", () => {
		if (targetReasoning.header.getAttribute("aria-expanded") === "true") return;
		targetReasoningOpened += 1;
		targetReasoning.header.setAttribute("aria-expanded", "true");
		const body = document.createElement("div");
		body.textContent = "推理正文：这里在收起时没有挂载，包含 推理展开专用词。";
		targetReasoning.root.appendChild(body);
	});
	const decoyReasoning = makeReasoningRow("reasoning-decoy", "14:assistant-step91:1");
	decoyReasoning.header.textContent = "另一段推理。";
	let decoyReasoningOpened = 0;
	decoyReasoning.header.addEventListener("click", () => {
		decoyReasoningOpened += 1;
		decoyReasoning.header.setAttribute("aria-expanded", "true");
	});
	eventEntries = [
		{
			type: "event",
			event: {
				type: "assistant/message",
				seq: 3,
				time: 3,
				data: {
					turn: reasoningTurn,
					step: 0,
					message: {
						id: "reasoning-target",
						role: "assistant",
						source: { kind: "model", provider: "p", model: "m" },
						content: [{ type: "reasoning", text: "推理正文：这里在收起时没有挂载，包含 推理展开专用词。" }],
					},
					stream: [],
				},
			},
		},
	];
	findPanel = await openFind(false);
	findInput = findPanel.querySelector(".ctk-input");
	setInputValue(findInput, "推理展开专用词");
	await tick(520);
	const reasoningRows = [...findPanel.querySelectorAll(".ctk-row")];
	check("reasoning: event result appears", reasoningRows.length === 1, "rows=" + reasoningRows.length);
	if (reasoningRows.length > 0) {
		reasoningRows[0].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	}
	await tick(260);
	const reasoningCurrent = highlights.get("dsh-search-switch-dyb-current");
	const reasoningAnchored = reasoningCurrent !== undefined && reasoningCurrent.ranges.length > 0;
	check(
		"reasoning: collapsed body expands on click",
		targetReasoningOpened === 1 && targetReasoning.header.getAttribute("aria-expanded") === "true",
		"opened=" + targetReasoningOpened,
	);
	check(
		"reasoning: decoy row is not expanded",
		decoyReasoningOpened === 0,
		"opened=" + decoyReasoningOpened,
	);
	check(
		"reasoning: mounted body anchors",
		reasoningAnchored,
		reasoningCurrent ? "ranges=" + reasoningCurrent.ranges.length : "no highlight",
	);
	const reasoningTargetKey =
		reasoningAnchored && reasoningCurrent.ranges[0] !== undefined
			? rowKeyOfRange(reasoningCurrent.ranges[0])
			: null;
	check(
		"reasoning: target row is correct",
		reasoningTargetKey === "reasoning-target",
		"target=" + String(reasoningTargetKey),
	);
	if (reasoningAnchored) {
		const reasoningText = reasoningCurrent.ranges.map((range) => range.toString()).join("");
		check("reasoning: query is highlighted", reasoningText.includes("推理展开专用词"), reasoningText);
	} else {
		check("reasoning: query is highlighted", false, "no anchor");
	}
	await closeFind(findPanel);
	eventEntries = null;
	for (const listener of [...eventListeners]) listener();
	targetReasoning.row.remove();
	decoyReasoning.row.remove();
	await tick(80);

	headerRoot.unmount();
	gripRoot.unmount();
	settingsRoot.unmount();
	await tick(40);
	dom.window.close();

	console.log("");
	const passed = checks - failures.length;
	console.log(`RESULT ${passed}/${checks} passed`);
	if (failures.length === 0) {
		console.log("ALL CHECKS PASSED");
		process.exit(0);
	}
	console.log("FAILURES (" + failures.length + "):");
	for (const failure of failures) console.log(" - " + failure);
	process.exit(1);
}
