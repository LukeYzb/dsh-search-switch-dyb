/**
 * dsh-search-switch-dyb — 一个插件，四个可单独开关的对话界面修正。
 *
 * 1. 搜索当前会话：会话头部放大镜 / Ctrl+F（macOS ⌘F），左上角落出搜索面板（可拖高度）。
 * 2. 模糊匹配：搜索面板与 @ 会话候选共用；搜索里字与字之间最多隔 5 个字符。
 * 3. 拖动调整输入框高度：输入框上沿把手，最小三行、最大 500px；双击横条折叠/展开。
 * 4. 确认按钮靠左：审批 / 提问 / 计划确认卡片的操作按钮从右下角挪到左下角，避开右下角常出现的系统消息弹窗，避免误点。
 *
 * 设置：设置 → 独立分区「搜索和布局」（四个开关 + 恢复默认），存 localStorage
 * （key: dsh.conversation-toolkit:v1），改完立即生效、无需刷新。
 *
 * 四个功能彼此独立：关掉哪个就卸掉哪个的 DOM / CSS，不碰宿主代码。
 * 名字后缀 -dyb = 大尾巴（山东话读 yǐ bā），是作者的插件统一后缀。
 */
window.__ModuleLoader__.load({
	id: "dsh-search-switch-dyb",
	factory(require) {
		const React = require("react");
		const ReactDOM = require("react-dom");
		const primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		const h = React.createElement;

		const NS = "search-switch";
		/** 快捷键提示按平台显示：macOS 用 ⌘F，其余用 Ctrl+F。 */
		const IS_MAC =
			typeof navigator !== "undefined" &&
			/Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || "");
		/** Host loader entry id (see cordis.patch.yml) — also the host settings namespace. */
		const ENTRY_ID = "search-switch-dyb";
		const SETTINGS_KEY = "dsh.conversation-toolkit:v1";
		/** 模块级翻译器：@ 候选的标记文案在 React 之外也要用。 */
		let translate = translator(null);

		// ---------- 功能一：会话内查找 ----------
		const FIND_EVENT_OPEN = "dsh-search-switch-dyb:find-open";
		const FIND_HEIGHT_KEY = "dsh.conversation-toolkit:find-height";
		const FIND_HEIGHT_LEGACY = "dsh.conversation-find:height";
		/** 折叠态：存在即表示面板已折叠到最小高度。 */
		const FIND_COLLAPSED_KEY = "dsh.conversation-toolkit:find-collapsed";
		/** 折叠前的高度（数字）或 "default"（原来就是默认高度）。 */
		const FIND_EXPAND_KEY = "dsh.conversation-toolkit:find-expand";
		const HIGHLIGHT_ALL = "dsh-search-switch-dyb";
		const HIGHLIGHT_CURRENT = "dsh-search-switch-dyb-current";
		const FIND_MIN_H = 140;
		const FIND_MAX_H = 720;
		const FIND_DEFAULT_H = 320;
		const FIND_STEP = 24;
		const FIND_PANEL_W = 400;
		const FIND_MAX_MATCHES = 400;
		const FIND_FLAGS_KEY = "dsh.conversation-toolkit:find-flags";
		const FIND_RECENT_KEY = "dsh.conversation-toolkit:find-recent";
		const FIND_RECENT_MAX = 8;
		const FIND_FLAG_DEFAULTS = Object.freeze({ caseSensitive: false, wholeWord: false, regex: false });
		/** 当前会话搜索的来源角色筛选（值, 字典键）。 */
		const ROLE_FILTERS = [
			["all", "role.all"],
			["user", "role.user"],
			["assistant", "role.assistant"],
			["reasoning", "role.reasoning"],
			["toolCall", "role.toolCall"],
			["toolResult", "role.toolResult"],
			["context", "role.context"],
		];

		// 全局搜索用到的宿主服务（apply 里注入；取不到时局部搜索照常工作）
		/** (query, signal) => Promise<RemoteResult<{ items, hasMore }>> */
		let sessionSearchService = null;
		/** ObservableSnapshot<SessionListState>，用来把 sessionId 换成会话标题 */
		let sessionListSource = null;
		/** (sessionId) => void，点全局结果后打开对应会话 */
		let sessionOpener = null;
		/** 从全局结果跳转后，等目标会话挂载再自动打开本地搜索 */
		let pendingFindQuery = null;
		/** (sessionId) => SessionEventLikeEntry[] | null：读取当前会话的事件窗口（整段对话）。 */
		let sessionEventReader = null;
		/** (sessionId, listener) => 取消订阅函数 | null：事件窗口变化时触发重扫。 */
		let sessionEventSubscribe = null;
		/** 当前面板里的查询（快捷键关闭时记进「最近搜索」）。 */
		let currentFindQuery = "";
		/** 当前面板的模式（头部用快捷键切换时判断该关闭还是换模式）。 */
		let currentFindMode = "session";

		// ---------- 功能二：输入框高度 ----------
		const PIN_VAR = "--dsh-composer-pin-h";
		const COMPOSER_HEIGHT_KEY = "dsh.composer-resize:height";
		/** 折叠态：存折叠后的滚动区高度（px），存在即表示当前折叠。 */
		const COMPOSER_COLLAPSED_KEY = "dsh.composer-resize:collapsed";
		/** 折叠前的状态：一个数字（原先钉的高度）或 "auto"（原先自动增高）。 */
		const COMPOSER_EXPAND_KEY = "dsh.composer-resize:expand";
		const COMPOSER_MIN_H = 48;
		const COMPOSER_MAX_H = 500;
		const COMPOSER_STEP = 24;
		const COMPOSER_DEFAULT_H = 336;
		const GRIP_CLASS = "ctk-grip";
		const DRAG_ROOT_CLASS = "ctk-resizing";

		// ---------- 功能一：扫描时整体跳过的子树 ----------
		const SKIP_SELECTOR = [
			"script",
			"style",
			"noscript",
			"svg",
			"textarea",
			"input",
			"select",
			"option",
			"button",
			'[role="button"]',
			'[role="tab"]',
			'[role="menu"]',
			'[aria-hidden="true"]',
			"[data-composer-seat]",
			"[data-queue-dock]",
			"[data-conversation-tabs]",
			"[data-width-handle]",
			"[data-text-interaction-exclude]",
			"[data-search-switch]",
			'[hidden]:not([hidden="until-found"])',
		].join(",");

		/**
		 * 宿主把折叠的推理 / 上下文 / 工具标题放在带 `data-disclosure-row` 的
		 * `role="button"` 行里。这些是对话内容而不是控件噪声，扫描与锚点查找要放行它们。
		 */
		function skippedTextNode(node) {
			const parent = node.parentElement;
			if (parent === null) return true;
			const skipped = parent.closest(SKIP_SELECTOR);
			if (skipped === null) return false;
			return !(
				skipped.hasAttribute("data-disclosure-row") &&
				skipped.closest("[data-chat-flow-key]") !== null
			);
		}

		// ============================================================
		// 设置存储：一个快照对象，三个布尔开关
		// ============================================================
		const SETTING_KEYS = ["search", "fuzzy", "composerHeight", "actionsLeft"];
		const SETTING_DEFAULTS = Object.freeze({
			search: true,
			fuzzy: true,
			composerHeight: true,
			actionsLeft: true,
		});

		function readSettings() {
			const next = { ...SETTING_DEFAULTS };
			try {
				const raw = window.localStorage.getItem(SETTINGS_KEY);
				if (raw === null) return Object.freeze(next);
				const parsed = JSON.parse(raw);
				if (parsed === null || typeof parsed !== "object") return Object.freeze(next);
				for (const key of SETTING_KEYS) {
					if (typeof parsed[key] === "boolean") next[key] = parsed[key];
				}
				// 兼容上一版只有 @ 的开关名
				if (typeof parsed.fuzzy !== "boolean" && typeof parsed.fuzzyReference === "boolean") {
					next.fuzzy = parsed.fuzzyReference;
				}
			} catch (error) {
				/* 隐私模式或坏数据：保持默认 */
			}
			return Object.freeze(next);
		}

		function writeSettings(value) {
			try {
				window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(value));
			} catch (error) {
				/* 只保留本次页面内的效果 */
			}
		}

		let settingsState = readSettings();
		const settingsListeners = new Set();
		/** 宿主配置表单（可用时作为权威来源），不可用时退回 localStorage。 */
		let hostForm = null;
		const HOST_MIGRATED_KEY = "dsh.conversation-toolkit:host-migrated";

		function getSettings() {
			return settingsState;
		}

		function subscribeSettings(listener) {
			settingsListeners.add(listener);
			return () => settingsListeners.delete(listener);
		}

		function notifySettings() {
			for (const listener of [...settingsListeners]) listener();
		}

		function pushToHost(key, value) {
			if (hostForm === null) return;
			try {
				const result = hostForm.set(key, value);
				if (result !== undefined && typeof result.catch === "function") result.catch(() => {});
			} catch (error) {
				/* 宿主拒绝写时保留本地值 */
			}
		}

		function setSetting(key, value) {
			if (settingsState[key] === value) return;
			settingsState = Object.freeze({ ...settingsState, [key]: value });
			writeSettings(settingsState);
			pushToHost(key, value);
			notifySettings();
		}

		/** 四个开关一起回到默认值。 */
		function resetSettings() {
			settingsState = Object.freeze({ ...SETTING_DEFAULTS });
			writeSettings(settingsState);
			for (const key of SETTING_KEYS) pushToHost(key, SETTING_DEFAULTS[key]);
			notifySettings();
		}

		/**
		 * 接上宿主的插件配置（ctx.configForms）：可用时以它为准，
		 * 首次接入把本地已有值推上去，之后跟随宿主变更。
		 * @param ctx - 插件根上下文。
		 */
		function connectHostSettings(ctx) {
			if (ctx.configForms === undefined || ctx.configForms === null) return;
			configFormsApi = ctx.configForms;
			let form;
			try {
				form = ctx.configForms.get(ENTRY_ID);
			} catch (error) {
				return;
			}
			if (form === undefined || form === null) return;
			const adopt = () => {
				let snapshot;
				try {
					snapshot = form.getSnapshot();
				} catch (error) {
					return;
				}
				if (snapshot.status !== "ready" || snapshot.value === undefined) return;
				if (hostForm === null) {
					hostForm = form;
					let migrated = false;
					try {
						migrated = window.localStorage.getItem(HOST_MIGRATED_KEY) === "1";
					} catch (error) {
						/* 忽略 */
					}
					if (!migrated) {
						for (const key of SETTING_KEYS) pushToHost(key, settingsState[key]);
						try {
							window.localStorage.setItem(HOST_MIGRATED_KEY, "1");
						} catch (error) {
							/* 忽略 */
						}
					}
				}
				let changed = false;
				const next = { ...settingsState };
				for (const key of SETTING_KEYS) {
					const value = snapshot.value[key];
					if (typeof value === "boolean" && value !== next[key]) {
						next[key] = value;
						changed = true;
					}
				}
				if (!changed) return;
				settingsState = Object.freeze(next);
				writeSettings(settingsState);
				notifySettings();
			};
			adopt();
			form.subscribe(adopt);
		}

		/** 订阅整个设置快照；快照对象只在真正变化时替换，满足 useSyncExternalStore。 */
		function useSettings() {
			return React.useSyncExternalStore(subscribeSettings, getSettings);
		}

		// ============================================================
		// 操控开关：把别的插件 Config 里已有的 boolean 开关挂到这里
		// ============================================================
		const PINS_KEY = "dsh.conversation-toolkit:pins";
		const PINS_COLLAPSED_KEY = "dsh.conversation-toolkit:pins-collapsed";
		/** 宿主 configForms 服务（连上宿主配置时赋值）。 */
		let configFormsApi = null;

		function readPinnedSwitches() {
			try {
				const raw = window.localStorage.getItem(PINS_KEY);
				if (raw === null) return [];
				const parsed = JSON.parse(raw);
				if (!Array.isArray(parsed)) return [];
				const out = [];
				for (const item of parsed) {
					if (item === null || typeof item !== "object") continue;
					if (typeof item.ns !== "string" || typeof item.key !== "string") continue;
					if (item.ns === "" || item.key === "") continue;
					if (out.some((entry) => entry.ns === item.ns && entry.key === item.key)) continue;
					out.push({ ns: item.ns, key: item.key });
				}
				return out;
			} catch (error) {
				return [];
			}
		}

		function writePinnedSwitches(items) {
			try {
				window.localStorage.setItem(PINS_KEY, JSON.stringify(items));
			} catch (error) {
				/* 只保留本次页面内的效果 */
			}
		}

		let pinnedSwitches = readPinnedSwitches();
		const pinnedListeners = new Set();

		function getPinnedSwitches() {
			return pinnedSwitches;
		}

		function subscribePinnedSwitches(listener) {
			pinnedListeners.add(listener);
			return () => pinnedListeners.delete(listener);
		}

		function setPinnedSwitches(next) {
			pinnedSwitches = next;
			writePinnedSwitches(next);
			for (const listener of [...pinnedListeners]) listener();
		}

		function pinSwitch(ns, key) {
			if (pinnedSwitches.some((entry) => entry.ns === ns && entry.key === key)) return;
			setPinnedSwitches([...pinnedSwitches, { ns, key }]);
		}

		function unpinSwitch(ns, key) {
			setPinnedSwitches(pinnedSwitches.filter((entry) => !(entry.ns === ns && entry.key === key)));
		}

		function readPinsCollapsed() {
			try {
				return window.localStorage.getItem(PINS_COLLAPSED_KEY) === "1";
			} catch (error) {
				return false;
			}
		}

		function writePinsCollapsed(collapsed) {
			try {
				window.localStorage.setItem(PINS_COLLAPSED_KEY, collapsed ? "1" : "0");
			} catch (error) {
				/* 忽略 */
			}
		}

		/**
		 * 从 schemastery 序列化 schema 里取顶层 boolean 字段。
		 * 序列化格式：`{ uid, refs: { [id]: { type, meta: { description, volatile }, dict } } }`；
		 * 也兼容直接拿着节点（dict 里是节点本身）的情况。
		 */
		function readBooleanFields(serialized) {
			const out = [];
			if (serialized === null || typeof serialized !== "object") return out;
			const refs =
				serialized.refs !== undefined && serialized.refs !== null && typeof serialized.refs === "object"
					? serialized.refs
					: null;
			const root =
				refs !== null && serialized.uid !== undefined && serialized.uid !== null
					? refs[serialized.uid]
					: serialized;
			if (root === null || root === undefined || typeof root !== "object") return out;
			const dict = root.dict;
			if (dict === null || dict === undefined || typeof dict !== "object") return out;
			for (const key of Object.keys(dict)) {
				const raw = dict[key];
				const node = refs !== null && typeof raw === "number" ? refs[raw] : raw;
				if (node === null || node === undefined || typeof node !== "object" || node.type !== "boolean") continue;
				const meta =
					node.meta !== undefined && node.meta !== null && typeof node.meta === "object" ? node.meta : {};
				out.push({
					key,
					label:
						typeof meta.description === "string" && meta.description.trim() !== ""
							? meta.description.trim()
							: key,
					// 宿主的设置服务只把 volatile 字段放进可编辑表单（且 toJSON 时抹掉了
					// meta.volatile），所以 describe 里看到的字段默认就是可实时生效的；
					// 只有 schema 明确写了 volatile: false 才标「需重载插件生效」。
					volatile: meta.volatile !== false,
				});
			}
			return out;
		}

		/** configForms.describe() 的当前快照；不可用时 null。 */
		function describeSnapshot() {
			if (configFormsApi === null || configFormsApi === undefined) return null;
			try {
				if (typeof configFormsApi.describe !== "function") return null;
				const face = configFormsApi.describe();
				if (face === null || face === undefined || typeof face.getSnapshot !== "function") return null;
				const snapshot = face.getSnapshot();
				return snapshot !== null && snapshot !== undefined ? snapshot : null;
			} catch (error) {
				return null;
			}
		}

		/** 展示用命名空间：去掉宿主 loader 的 `include:` 前缀（写回时仍用原始 ns）。 */
		function shortNamespace(ns) {
			return ns.startsWith("include:") ? ns.slice("include:".length) : ns;
		}

		/**
		 * 列出所有插件 Config 里的顶层 boolean 开关（按 label 排序）。
		 * @returns {Array<{ns: string, key: string, label: string, volatile: boolean}>}
		 */
		function collectSwitchCandidates() {
			const snapshot = describeSnapshot();
			const view = snapshot !== null && snapshot.view !== undefined && snapshot.view !== null ? snapshot.view : null;
			const namespaces = view !== null && Array.isArray(view.namespaces) ? view.namespaces : null;
			if (namespaces === null) return [];
			const out = [];
			for (const entry of namespaces) {
				if (entry === null || entry === undefined || typeof entry !== "object") continue;
				if (typeof entry.ns !== "string" || entry.ns === "" || entry.ns === ENTRY_ID) continue;
				for (const field of readBooleanFields(entry.schema)) {
					out.push({ ns: entry.ns, key: field.key, label: field.label, volatile: field.volatile });
				}
			}
			out.sort(
				(a, b) =>
					a.label.localeCompare(b.label) ||
					a.ns.localeCompare(b.ns) ||
					a.key.localeCompare(b.key),
			);
			return out;
		}

		// ============================================================
		// 文案
		// ============================================================
		const FALLBACK = {
			"settings.title": "dsh-search-switch-dyb",
			"settings.nav": "搜索和布局",
			"settings.description": "内置功能的开关；右上角「+」还能把别的插件已有的开关挂到这里。",
			"settings.search": "搜索当前会话",
			"settings.searchHint": "会话头部的放大镜按钮；Ctrl+F 搜本会话，Ctrl+Shift+F 搜全部会话",
			"settings.fuzzy": "模糊匹配",
			"settings.fuzzyHint": "会话内搜索与 @ 候选都支持乱序、多词匹配（精确命中优先）",
			"settings.composerHeight": "拖动调整输入框高度",
			"settings.composerHeightHint": "输入框上沿的把手，最小三行、最大 500px；双击横条折叠/展开",
			"settings.actionsLeft": "确认按钮靠左",
			"settings.actionsLeftHint": "审批、提问、计划确认卡片的按钮从右下角挪到左下角，避开右下角常出现的系统消息弹窗，避免误点",
			"settings.reset": "恢复默认",
			"settings.resetHint": "四个开关全部回到默认（开）",
			"pins.add": "添加操控开关",
			"pins.existing": "已有插件开关",
			"pins.count": "匹配 {matched} / 共 {total}",
			"pins.empty": "没有匹配的开关",
			"pins.added": "已添加",
			"pins.addedTitle": "已添加的开关",
			"pins.remove": "移除",
			"pins.source": "来自 {ns}",
			"pins.needReload": "需重载插件生效",
			"pins.unavailable": "不可用",
			open: "搜索当前会话",
			placeholder: "在当前会话中搜索",
			prev: "上一个匹配",
			next: "下一个匹配",
			close: "关闭搜索",
			results: "搜索结果",
			resize: "拖动调整搜索面板高度，双击横条折叠/展开",
			"hint.idle": "输入关键词，搜索当前会话里已经加载的内容；折叠的内容会自动展开。",
			empty: "没有找到匹配。更早的历史可能还没有加载进来。",
			"paging.load": "加载更早的消息再搜",
			"paging.busy": "正在加载更早的消息…",
			searching: "搜索中…",
			"mode.session": "当前会话",
			"mode.global": "全部会话",
			"mode.switch": "切换搜索范围（Ctrl+Shift+F 搜全部会话）",
			"global.hint": "输入关键词，搜索所有会话里已索引的消息。",
			"global.empty": "没有匹配的会话。",
			"global.more": "还有更多结果，输入更精确的关键词试试。",
			"global.error": "全局搜索失败",
			"global.unavailable": "全局搜索不可用：宿主没有提供会话搜索服务。",
			"global.disabled":
				"这个 DSH 部署没有开启会话全文索引，目前只能按会话标题匹配。要搜消息内容，请在 profile 的 cordis.patch.yml 里把 session-query-sqlite 的 openAt 改成 first-search（见 README）。",
			"global.titleNone": "没有标题匹配的会话。",
			"global.titleTag": "标题匹配",
			"count.none": "没有结果",
			"scope.label": "搜索范围",
			"scope.directory": "会话目录",
			"scope.content": "会话内容",
			"scope.all": "会话全部",
			"flag.label": "匹配选项",
			"flag.case": "区分大小写",
			"flag.word": "整词匹配",
			"flag.regex": "正则表达式",
			"recent.title": "最近搜索",
			"recent.clear": "清空",
			"regex.invalid": "正则表达式有误",
			"global.flagsNote":
				"「会话内容」由宿主索引检索：仅字面量、不区分大小写；区分大小写 / 整词只作用于「会话目录」。",
			"global.regexNote":
				"「会话内容」由宿主索引检索，不支持正则；把范围改成「会话目录」或关掉正则。",
			"role.user": "你",
			"role.assistant": "助手",
			"role.tool": "工具",
			"role.other": "内容",
			"role.reasoning": "推理",
			"role.toolCall": "工具调用",
			"role.toolResult": "工具结果",
			"role.context": "上下文",
			"role.all": "全部",
			"role.filter": "来源角色",
			turn: "第 {n} 轮",
			folded: "折叠中",
			fuzzyTag: "近似",
			truncated: "只显示前 {n} 处",
			"grip.label": "拖动调整输入框高度，双击横条折叠/展开",
			"grip.title": "拖动调整高度 · 双击折叠/展开",
		};

		const ZH = {
			"settings.title": "dsh-search-switch-dyb",
			"settings.nav": "搜索和布局",
			"settings.description": "内置功能的开关；右上角「+」还能把别的插件已有的开关挂到这里。",
			"settings.search": "搜索当前会话",
			"settings.searchHint": "会话头部的放大镜按钮；Ctrl+F 搜本会话，Ctrl+Shift+F 搜全部会话",
			"settings.fuzzy": "模糊匹配",
			"settings.fuzzyHint": "会话内搜索与 @ 候选都支持乱序、多词匹配（精确命中优先）",
			"settings.composerHeight": "拖动调整输入框高度",
			"settings.composerHeightHint": "输入框上沿的把手，最小三行、最大 500px；双击横条折叠/展开",
			"settings.actionsLeft": "确认按钮靠左",
			"settings.actionsLeftHint": "审批、提问、计划确认卡片的按钮从右下角挪到左下角，避开右下角常出现的系统消息弹窗，避免误点",
			"settings.reset": "恢复默认",
			"settings.resetHint": "四个开关全部回到默认（开）",
			"pins.add": "添加操控开关",
			"pins.existing": "已有插件开关",
			"pins.count": "匹配 {matched} / 共 {total}",
			"pins.empty": "没有匹配的开关",
			"pins.added": "已添加",
			"pins.addedTitle": "已添加的开关",
			"pins.remove": "移除",
			"pins.source": "来自 {ns}",
			"pins.needReload": "需重载插件生效",
			"pins.unavailable": "不可用",
			open: "搜索当前会话",
			placeholder: "在当前会话中搜索",
			prev: "上一个匹配",
			next: "下一个匹配",
			close: "关闭搜索",
			results: "搜索结果",
			resize: "拖动调整搜索面板高度，双击横条折叠/展开",
			"hint.idle": "输入关键词，搜索当前会话里已经加载的内容；折叠的内容会自动展开。",
			empty: "没有找到匹配。更早的历史可能还没有加载进来。",
			"paging.load": "加载更早的消息再搜",
			"paging.busy": "正在加载更早的消息…",
			searching: "搜索中…",
			"mode.session": "当前会话",
			"mode.global": "全部会话",
			"mode.switch": "切换搜索范围（Ctrl+Shift+F 搜全部会话）",
			"global.hint": "输入关键词，搜索所有会话里已索引的消息。",
			"global.empty": "没有匹配的会话。",
			"global.more": "还有更多结果，输入更精确的关键词试试。",
			"global.error": "全局搜索失败",
			"global.unavailable": "全局搜索不可用：宿主没有提供会话搜索服务。",
			"global.disabled":
				"这个 DSH 部署没有开启会话全文索引，目前只能按会话标题匹配。要搜消息内容，请在 profile 的 cordis.patch.yml 里把 session-query-sqlite 的 openAt 改成 first-search（见 README）。",
			"global.titleNone": "没有标题匹配的会话。",
			"global.titleTag": "标题匹配",
			"count.none": "没有结果",
			"scope.label": "搜索范围",
			"scope.directory": "会话目录",
			"scope.content": "会话内容",
			"scope.all": "会话全部",
			"flag.label": "匹配选项",
			"flag.case": "区分大小写",
			"flag.word": "整词匹配",
			"flag.regex": "正则表达式",
			"recent.title": "最近搜索",
			"recent.clear": "清空",
			"regex.invalid": "正则表达式有误",
			"global.flagsNote":
				"「会话内容」由宿主索引检索：仅字面量、不区分大小写；区分大小写 / 整词只作用于「会话目录」。",
			"global.regexNote":
				"「会话内容」由宿主索引检索，不支持正则；把范围改成「会话目录」或关掉正则。",
			"role.user": "你",
			"role.assistant": "助手",
			"role.tool": "工具",
			"role.other": "内容",
			"role.reasoning": "推理",
			"role.toolCall": "工具调用",
			"role.toolResult": "工具结果",
			"role.context": "上下文",
			"role.all": "全部",
			"role.filter": "来源角色",
			turn: "第 {n} 轮",
			folded: "折叠中",
			fuzzyTag: "近似",
			truncated: "只显示前 {n} 处",
			"grip.label": "拖动调整输入框高度，双击横条折叠/展开",
			"grip.title": "拖动调整高度 · 双击折叠/展开",
		};

		const EN = {
			"settings.title": "dsh-search-switch-dyb",
			"settings.nav": "Search & Layout",
			"settings.description": "Built-in feature switches; the + button pins switches that already exist in other plugins.",
			"settings.search": "Find in this conversation",
			"settings.searchHint": "The magnifier in the session header; Ctrl+F for this chat, Ctrl+Shift+F for all chats",
			"settings.fuzzy": "Fuzzy matching",
			"settings.fuzzyHint":
				"Both the in-conversation search and @ candidates match out of order and across words; exact hits come first",
			"settings.composerHeight": "Drag to resize the composer",
			"settings.composerHeightHint":
				"Handle on the composer's top edge, from three lines up to 500px; double-click the composer to collapse/expand",
			"settings.actionsLeft": "Decision buttons on the left",
			"settings.actionsLeftHint":
				"Moves approval, question, and plan-review buttons from the bottom-right to the bottom-left, away from system message popups that often appear there",
			"settings.reset": "Reset to defaults",
			"settings.resetHint": "Turns all four switches back on",
			"pins.add": "Add a switch",
			"pins.existing": "Existing plugin switches",
			"pins.count": "{matched} of {total} shown",
			"pins.empty": "No matching switches",
			"pins.added": "Added",
			"pins.addedTitle": "Added switches",
			"pins.remove": "Remove",
			"pins.source": "From {ns}",
			"pins.needReload": "Needs a plugin reload",
			"pins.unavailable": "Unavailable",
			open: "Find in this conversation",
			placeholder: "Find in this conversation",
			prev: "Previous match",
			next: "Next match",
			close: "Close find",
			results: "Find results",
			resize: "Drag to resize the find panel; double-click the bar to collapse/expand",
			"hint.idle":
				"Type to search what this conversation has loaded; folded content opens automatically.",
			empty: "No matches. Older history may not be loaded yet.",
			"paging.load": "Load earlier messages and search again",
			"paging.busy": "Loading earlier messages…",
			searching: "Searching…",
			"mode.session": "This chat",
			"mode.global": "All chats",
			"mode.switch": "Switch search scope (Ctrl+Shift+F searches all chats)",
			"global.hint": "Type to search indexed messages across every chat.",
			"global.empty": "No matching chats.",
			"global.more": "More results exist — try a more specific phrase.",
			"global.error": "Global search failed",
			"global.unavailable": "Global search unavailable: the host exposes no session search.",
			"global.disabled":
				"This DSH deployment has the session full-text index disabled, so only chat titles can match. To search message content, set session-query-sqlite openAt to first-search in the profile's cordis.patch.yml (see README).",
			"global.titleNone": "No chat titles match.",
			"global.titleTag": "Title match",
			"scope.label": "Search scope",
			"scope.directory": "Chat titles",
			"scope.content": "Chat content",
			"scope.all": "All",
			"flag.label": "Match options",
			"flag.case": "Case sensitive",
			"flag.word": "Whole word",
			"flag.regex": "Regular expression",
			"recent.title": "Recent searches",
			"recent.clear": "Clear",
			"regex.invalid": "Invalid regular expression",
			"global.flagsNote":
				"“Chat content” uses the host index (literal, case-insensitive); Case sensitive / Whole word only apply to chat titles.",
			"global.regexNote":
				"“Chat content” uses the host index and does not support regex; switch the scope to Chat titles or turn regex off.",
			"count.none": "No results",
			"role.user": "You",
			"role.assistant": "Assistant",
			"role.tool": "Tool",
			"role.other": "Content",
			"role.reasoning": "Reasoning",
			"role.toolCall": "Tool call",
			"role.toolResult": "Tool result",
			"role.context": "Context",
			"role.all": "All",
			"role.filter": "Source role",
			turn: "Turn {n}",
			folded: "Folded",
			fuzzyTag: "Near",
			truncated: "Showing the first {n}",
			"grip.label": "Drag to resize the composer; double-click the bar to collapse/expand",
			"grip.title": "Drag to resize · double-click to collapse/expand",
		};

		function translator(bind) {
			return function t(key) {
				if (typeof bind === "function") {
					const value = bind(key);
					if (typeof value === "string" && value !== "" && value !== key) return value;
				}
				const fallback = FALLBACK[key];
				return fallback === undefined ? key : fallback;
			};
		}

		function fill(template, params) {
			return String(template).replace(/\{(\w+)\}/g, (whole, name) =>
				params[name] === undefined ? whole : String(params[name]),
			);
		}

		// ============================================================
		// 通用小工具
		// ============================================================
		function readNumber(key) {
			try {
				const raw = window.localStorage.getItem(key);
				if (raw === null) return null;
				const value = Number(raw);
				return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
			} catch (error) {
				return null;
			}
		}

		function writeNumber(key, value) {
			try {
				window.localStorage.setItem(key, String(Math.round(value)));
			} catch (error) {
				/* 忽略 */
			}
		}

		/** 查找选项（区分大小写 / 整词 / 正则），存本地。 */
		function readFindFlags() {
			const next = { ...FIND_FLAG_DEFAULTS };
			try {
				const raw = window.localStorage.getItem(FIND_FLAGS_KEY);
				if (raw === null) return next;
				const parsed = JSON.parse(raw);
				if (parsed === null || typeof parsed !== "object") return next;
				for (const key of Object.keys(FIND_FLAG_DEFAULTS)) {
					if (typeof parsed[key] === "boolean") next[key] = parsed[key];
				}
			} catch (error) {
				/* 隐私模式或坏数据：保持默认 */
			}
			return next;
		}

		function writeFindFlags(flags) {
			try {
				window.localStorage.setItem(FIND_FLAGS_KEY, JSON.stringify(flags));
			} catch (error) {
				/* 只保留本次页面内的效果 */
			}
		}

		/** 最近搜索（最新在前，去重，最多 {@link FIND_RECENT_MAX} 条）。 */
		function readRecentQueries() {
			try {
				const raw = window.localStorage.getItem(FIND_RECENT_KEY);
				if (raw === null) return [];
				const parsed = JSON.parse(raw);
				if (!Array.isArray(parsed)) return [];
				const out = [];
				for (const item of parsed) {
					if (typeof item !== "string") continue;
					const text = item.trim();
					if (text === "" || out.includes(text)) continue;
					out.push(text);
					if (out.length >= FIND_RECENT_MAX) break;
				}
				return out;
			} catch (error) {
				return [];
			}
		}

		function writeRecentQueries(list) {
			try {
				window.localStorage.setItem(FIND_RECENT_KEY, JSON.stringify(list));
			} catch (error) {
				/* 只保留本次页面内的效果 */
			}
		}

		/** 把一次查询记进「最近搜索」并落盘（面板没开着时快捷键关闭也能记）。 */
		function rememberRecentQuery(value) {
			const next = value === null || value === undefined ? "" : String(value).trim();
			if (next === "") return;
			const updated = [next, ...readRecentQueries().filter((item) => item !== next)].slice(0, FIND_RECENT_MAX);
			writeRecentQueries(updated);
		}

		function transcriptRoot() {
			const all = document.querySelectorAll("[data-conversation-scroll]");
			if (all.length === 0) return null;
			const main = [];
			for (const element of all) {
				if (element.getClientRects().length === 0) continue;
				if (element.closest("[data-sidebar-right-panel]") !== null) continue;
				main.push(element);
			}
			if (main.length > 0) return main[0];
			for (const element of all) {
				if (element.getClientRects().length > 0) return element;
			}
			return all[0];
		}

		/** 一个样式片段一个 <style>：开关某个功能时整段卸掉。 */
		function installStyles(part, text) {
			const selector = 'style[data-plugin="dsh-search-switch-dyb"][data-part="' + part + '"]';
			const previous = document.querySelector(selector);
			if (previous !== null) previous.remove();
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-search-switch-dyb";
			tag.dataset.part = part;
			tag.textContent = text;
			document.head.appendChild(tag);
			return () => {
				if (tag.parentNode !== null) tag.parentNode.removeChild(tag);
			};
		}

		/**
		 * 垂直拖拽：pointer capture + 夹紧 + 双击复位 + 方向键微调。
		 * 搜索面板的下沿和输入框的上沿共用这一套。
		 * @param options.ref - 手柄元素引用（用于 pointer capture）。
		 * @param options.direction - 1：向下拖变大（面板下沿）；-1：向上拖变大（输入框上沿）。
		 * @param options.step - 方向键每次的像素步长（Shift 乘 4）。
		 * @param options.readStart - 拖拽开始时读取当前高度。
		 * @param options.clamp - 夹紧函数。
		 * @param options.onPreview - 拖动中回传实时高度。
		 * @param options.onCommit - 松手 / 按键后回传最终高度（含持久化）。
		 * @param options.onReset - 双击或 Esc 复位。
		 * @param options.onActiveChange - 拖拽开始 / 结束。
		 */
		function useVerticalDrag(options) {
			const dragRef = React.useRef(null);
			const lastTapRef = React.useRef(0);

			const finish = (event) => {
				const state = dragRef.current;
				dragRef.current = null;
				options.onActiveChange(false);
				document.documentElement.classList.remove(DRAG_ROOT_CLASS);
				const element = options.ref.current;
				if (element !== null && element !== undefined && typeof element.hasPointerCapture === "function") {
					try {
						if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
					} catch (error) {
						/* 忽略 */
					}
				}
				if (state === null) return;
				if (state.moved) {
					options.onCommit(state.last);
					return;
				}
				const now = Date.now();
				if (now - lastTapRef.current < 350) {
					lastTapRef.current = 0;
					const toggle = typeof options.onToggle === "function" ? options.onToggle : options.onReset;
					toggle();
					return;
				}
				lastTapRef.current = now;
			};

			return {
				onPointerDown(event) {
					if (event.button !== 0) return;
					event.preventDefault();
					event.stopPropagation();
					const start = options.readStart();
					dragRef.current = { startY: event.clientY, startH: start, last: start, moved: false };
					options.onActiveChange(true);
					document.documentElement.classList.add(DRAG_ROOT_CLASS);
					const element = options.ref.current;
					if (element !== null && element !== undefined && typeof element.setPointerCapture === "function") {
						try {
							element.setPointerCapture(event.pointerId);
						} catch (error) {
							/* 捕获失败也能拖 */
						}
					}
				},
				onPointerMove(event) {
					const state = dragRef.current;
					if (state === null) return;
					const delta = (event.clientY - state.startY) * options.direction;
					if (Math.abs(delta) > 1) state.moved = true;
					const next = options.clamp(state.startH + delta);
					state.last = next;
					options.onPreview(next);
				},
				onPointerUp: finish,
				onPointerCancel: finish,
				onLostPointerCapture: finish,
				onKeyDown(event) {
					const key = event.key;
					if (key !== "ArrowUp" && key !== "ArrowDown" && key !== "Escape") return;
					event.preventDefault();
					event.stopPropagation();
					if (key === "Escape") {
						options.onReset();
						return;
					}
					const step = (event.shiftKey ? options.step * 4 : options.step) * options.direction;
					const delta = key === "ArrowDown" ? step : -step;
					options.onCommit(options.clamp(options.readStart() + delta));
				},
			};
		}

		// ============================================================
		// 功能一：会话内查找
		// ============================================================
		function clampFindHeight(value) {
			const rounded = Math.round(Number(value));
			if (!Number.isFinite(rounded)) return FIND_DEFAULT_H;
			const viewport = window.innerHeight || 900;
			const max = Math.max(FIND_MIN_H, Math.min(FIND_MAX_H, viewport - 160));
			return Math.min(Math.max(rounded, FIND_MIN_H), max);
		}

		function readFindHeight() {
			if (readNumber(FIND_COLLAPSED_KEY) !== null) return clampFindHeight(FIND_MIN_H);
			const saved = readNumber(FIND_HEIGHT_KEY);
			if (saved !== null) return clampFindHeight(saved);
			const legacy = readNumber(FIND_HEIGHT_LEGACY);
			return legacy === null ? clampFindHeight(FIND_DEFAULT_H) : clampFindHeight(legacy);
		}

		function isFindCollapsed() {
			return readNumber(FIND_COLLAPSED_KEY) !== null;
		}

		function clearFindCollapsed() {
			try {
				window.localStorage.removeItem(FIND_COLLAPSED_KEY);
				window.localStorage.removeItem(FIND_EXPAND_KEY);
			} catch (error) {
				/* 忽略 */
			}
		}

		/**
		 * 双击搜索面板：折叠到最小高度 ↔ 还原到折叠前的高度（原来是默认高度就回默认）。
		 * @param currentHeight - 当前高度，折叠前记下来用于还原。
		 * @returns 切换后的高度
		 */
		function toggleFindCollapsed(currentHeight) {
			if (isFindCollapsed()) {
				const remembered = window.localStorage.getItem(FIND_EXPAND_KEY);
				clearFindCollapsed();
				if (remembered === null || remembered === "default") return clampFindHeight(FIND_DEFAULT_H);
				const value = Number(remembered);
				return Number.isFinite(value) ? clampFindHeight(value) : clampFindHeight(FIND_DEFAULT_H);
			}
			try {
				const current = Math.round(Number(currentHeight));
				window.localStorage.setItem(
					FIND_EXPAND_KEY,
					Number.isFinite(current) && current !== FIND_DEFAULT_H ? String(current) : "default",
				);
				window.localStorage.setItem(FIND_COLLAPSED_KEY, String(FIND_MIN_H));
			} catch (error) {
				/* 忽略 */
			}
			return clampFindHeight(FIND_MIN_H);
		}

		function panelBox(height) {
			const viewportWidth = window.innerWidth || 1280;
			const viewportHeight = window.innerHeight || 900;
			const root = transcriptRoot();
			const width = Math.min(FIND_PANEL_W, Math.max(240, viewportWidth - 96));
			let left = 24;
			let top = 72;
			if (root !== null) {
				const rect = root.getBoundingClientRect();
				if (rect.width > 0) left = rect.left + 16;
				if (rect.height > 0) top = rect.top + 16;
			}
			left = Math.min(Math.max(12, left), Math.max(12, viewportWidth - width - 12));
			top = Math.min(Math.max(12, top), Math.max(12, viewportHeight - FIND_MIN_H - 12));
			const maxHeight = Math.max(FIND_MIN_H, Math.min(FIND_MAX_H, viewportHeight - top - 96));
			return {
				left: Math.round(left),
				top: Math.round(top),
				width: Math.round(width),
				height: Math.min(clampFindHeight(height), maxHeight),
				maxHeight: Math.round(maxHeight),
			};
		}

		function highlightApi() {
			const api = window.CSS;
			if (api === undefined || api === null || api.highlights === undefined) return null;
			if (typeof window.Highlight !== "function") return null;
			return api.highlights;
		}

		function clearHighlights() {
			const registry = highlightApi();
			if (registry === null) return;
			registry.delete(HIGHLIGHT_ALL);
			registry.delete(HIGHLIGHT_CURRENT);
		}

		function paintHighlights(matches, current) {
			const registry = highlightApi();
			if (registry === null) return;
			if (matches.length === 0) {
				clearHighlights();
				return;
			}
			const all = new window.Highlight();
			for (const match of matches) for (const range of match.ranges) all.add(range);
			registry.set(HIGHLIGHT_ALL, all);
			const active = matches[current];
			if (active === undefined) {
				registry.delete(HIGHLIGHT_CURRENT);
				return;
			}
			const single = new window.Highlight();
			for (const range of active.ranges) single.add(range);
			registry.set(HIGHLIGHT_CURRENT, single);
		}

		function collapseWhitespace(text) {
			return text.replace(/\s+/g, " ");
		}

		/** 一个文本节点属于哪类内容（结果行标签的来源）。 */
		function describeNode(node) {
			const element = node.parentElement;
			const row = element === null ? null : element.closest("[data-chat-flow-key]");
			const bubble = element === null ? null : element.closest("[data-message-bubble]");
			const toolCard = element === null ? null : element.closest("[data-tool]");
			const folded = element !== null && element.closest('[hidden="until-found"]') !== null;
			const reasoning =
				element !== null &&
				element.closest('[data-chat-group-part="reasoning"], [data-turn-process-inline]') !== null;
			const flowKind = row === null ? "" : row.dataset.chatFlowKind || "";
			let kind = "other";
			if (bubble !== null) kind = "user";
			else if (toolCard !== null || flowKind === "tool-call" || flowKind === "tool" || flowKind === "tool-result") {
				kind = "tool";
			} else if (reasoning) kind = "reasoning";
			else if (flowKind === "message" || flowKind === "assistant-step" || flowKind === "assistant") {
				kind = "assistant";
			} else if (flowKind === "context") kind = "context";
			else if (flowKind === "user") kind = "user";
			const tool = toolCard === null ? "" : toolCard.getAttribute("data-tool") || "";
			const turn = row === null || row.dataset.chatTurn === undefined ? null : row.dataset.chatTurn;
			return { kind, tool, turn, folded };
		}

		/** 合并重叠/相邻的命中区间。 */
		function mergeSpans(spans) {
			const sorted = [...spans].sort((left, right) => left[0] - right[0]);
			const merged = [];
			for (const span of sorted) {
				const last = merged[merged.length - 1];
				if (last !== undefined && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
				else merged.push([span[0], span[1]]);
			}
			return merged;
		}

		/** 归一化查找选项。 */
		function normalizeFindFlags(flags) {
			return {
				caseSensitive: flags !== null && flags !== undefined && flags.caseSensitive === true,
				wholeWord: flags !== null && flags !== undefined && flags.wholeWord === true,
				regex: flags !== null && flags !== undefined && flags.regex === true,
			};
		}

		/**
		 * 整词边界：只把 ASCII 字母数字下划线当「词内字符」，中文和标点算分隔符，
		 * 这样中文查询不会被整词模式误伤。
		 */
		function isWordChar(character) {
			return character !== undefined && character !== null && character !== "" && /[A-Za-z0-9_]/.test(character);
		}

		function wholeWordOk(text, from, to) {
			return !isWordChar(text[from - 1]) && !isWordChar(text[to]);
		}

		/**
		 * 编译查询：正则模式整句作 pattern（不拆词）；字面量模式按空白拆词。
		 * @returns {{invalid: boolean, tokens: string[], regex: RegExp|null, flags: object}}
		 */
		function compileFindQuery(query, flags) {
			const options = normalizeFindFlags(flags);
			const text = String(query === null || query === undefined ? "" : query);
			if (options.regex) {
				const pattern = text.trim() === "" ? "" : text;
				let regex = null;
				if (pattern !== "") {
					try {
						regex = new RegExp(pattern, options.caseSensitive ? "g" : "gi");
					} catch (error) {
						regex = null;
					}
				}
				return { invalid: pattern !== "" && regex === null, tokens: [], regex, flags: options };
			}
			return { invalid: false, tokens: text.trim().split(/\s+/).filter(Boolean), regex: null, flags: options };
		}

		/** 精确：每个词都要作为子串出现（同一节点内），返回所有出现位置。 */
		function exactSpans(text, tokens, flags) {
			const options = normalizeFindFlags(flags);
			const haystack = options.caseSensitive ? text : text.toLowerCase();
			const spans = [];
			for (const token of tokens) {
				const needle = options.caseSensitive ? token : token.toLowerCase();
				if (needle === "") continue;
				let from = 0;
				let hits = 0;
				while (hits < 8) {
					let at = haystack.indexOf(needle, from);
					while (options.wholeWord === true && at >= 0 && !wholeWordOk(text, at, at + needle.length)) {
						at = haystack.indexOf(needle, at + 1);
					}
					if (at < 0) break;
					spans.push([at, at + needle.length]);
					from = at + needle.length;
					hits += 1;
				}
				if (hits === 0) return null;
			}
			return mergeSpans(spans);
		}

		/** 正则：一段文本里的所有非空匹配位置。 */
		function regexSpans(text, regex, flags) {
			if (regex === null || regex === undefined) return null;
			const options = normalizeFindFlags(flags);
			regex.lastIndex = 0;
			const spans = [];
			let match = null;
			let tries = 0;
			while ((match = regex.exec(text)) !== null && spans.length < 40 && tries < 400) {
				tries += 1;
				if (match[0] === "") {
					regex.lastIndex = match.index + 1;
					if (regex.lastIndex > text.length) break;
					continue;
				}
				if (options.wholeWord === true && !wholeWordOk(text, match.index, match.index + match[0].length)) continue;
				spans.push([match.index, match.index + match[0].length]);
			}
			regex.lastIndex = 0;
			return spans.length === 0 ? null : mergeSpans(spans);
		}

		/** 目录（标题 / 路径）匹配：多词 AND 或正则，支持大小写与整词。 */
		function queryMatchesText(compiled, text) {
			if (compiled === null || compiled === undefined || compiled.invalid) return false;
			if (compiled.regex !== null) return regexSpans(text, compiled.regex, compiled.flags) !== null;
			if (compiled.tokens.length === 0) return false;
			return exactSpans(text, compiled.tokens, compiled.flags) !== null;
		}

		/** 模糊匹配时相邻字符之间最多允许跳过的字符数。 */
		const FUZZY_MAX_GAP = 5;

		/** 模糊：每个词按「子串 → 有间隔上限的子序列」匹配，返回命中位置与总分。 */
		function fuzzySpans(text, tokens, flags) {
			const options = normalizeFindFlags(flags);
			const haystack = options.caseSensitive ? text : text.toLowerCase();
			const spans = [];
			let score = 0;
			for (const token of tokens) {
				const needle = options.caseSensitive ? token : token.toLowerCase();
				if (needle === "") continue;
				let hit = null;
				let from = 0;
				while (hit === null) {
					const at = haystack.indexOf(needle, from);
					if (at < 0) break;
					if (options.wholeWord !== true || wholeWordOk(text, at, at + needle.length)) {
						hit = { spans: [[at, at + needle.length]], score: 700 - Math.min(at, 200) };
						break;
					}
					from = at + 1;
				}
				if (hit === null) {
					const characters = [];
					let cursor = 0;
					let gap = 0;
					let previousEnd = -1;
					for (const character of needle) {
						const found = haystack.indexOf(character, cursor);
						if (found < 0) return null;
						if (previousEnd >= 0) {
							const skipped = found - previousEnd;
							if (skipped > FUZZY_MAX_GAP) return null;
							gap += skipped;
						}
						characters.push([found, found + character.length]);
						previousEnd = found + character.length;
						cursor = previousEnd;
					}
					const first = characters[0][0];
					const last = characters[characters.length - 1][1];
					if (options.wholeWord === true && !wholeWordOk(text, first, last)) return null;
					hit = { spans: clusterSpans(characters), score: 320 - Math.min(gap, 200) };
				}
				spans.push(...hit.spans);
				score += hit.score;
			}
			return { spans: mergeSpans(spans), score };
		}

		/** 同一词内的散落字符：间隔不超过上限就并成一段，高亮看起来是"连着的一句"。 */
		function clusterSpans(spans) {
			const merged = [];
			for (const span of spans) {
				const last = merged[merged.length - 1];
				if (last !== undefined && span[0] - last[1] <= FUZZY_MAX_GAP) last[1] = Math.max(last[1], span[1]);
				else merged.push([span[0], span[1]]);
			}
			return merged;
		}

		/** 摘要片段：以命中区间为窗口切段，命中处渲染 <mark>。 */
		function snippetSegments(text, spans) {
			if (spans.length === 0) return [];
			const start = Math.max(0, spans[0][0] - 48);
			const end = Math.min(text.length, spans[spans.length - 1][1] + 80);
			const inside = spans
				.map(([from, to]) => [Math.max(from, start), Math.min(to, end)])
				.filter(([from, to]) => to > from);
			const segments = [];
			let cursor = start;
			for (const [from, to] of inside) {
				if (from > cursor) segments.push({ text: collapseWhitespace(text.slice(cursor, from)), hit: false });
				segments.push({ text: collapseWhitespace(text.slice(from, to)), hit: true });
				cursor = to;
			}
			if (cursor < end) segments.push({ text: collapseWhitespace(text.slice(cursor, end)), hit: false });
			return segments.filter((segment) => segment.text !== "");
		}

		/** 一个节点的命中：多段 Range（高亮用）+ 一段锚点（滚动用）+ 摘要片段。 */
		function buildMatch(node, text, spans, score, near) {
			const ranges = spans.map(([from, to]) => {
				const range = document.createRange();
				range.setStart(node, from);
				range.setEnd(node, to);
				return range;
			});
			const anchor = document.createRange();
			anchor.setStart(node, spans[0][0]);
			anchor.setEnd(node, spans[spans.length - 1][1]);
			return {
				...describeNode(node),
				node,
				score,
				near: near === true,
				ranges,
				anchor,
				segments: snippetSegments(text, spans),
			};
		}

		/**
		 * 扫一遍文本节点。
		 * @param mode - "exact" 子串命中 / "fuzzy" 近似命中。
		 * @param skip - fuzzy 模式下已经精确命中的节点，跳过。
		 */
		/**
		 * 扫一遍文本节点，对每个节点套用调用方给的匹配函数。
		 * @param matcher - (text) => {spans, score, near} | null。
		 * @param skip - fuzzy 模式下已经精确命中的节点，跳过。
		 */
		function collectNodes(root, matcher, skip) {
			const results = [];
			const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
				acceptNode(node) {
					const value = node.nodeValue;
					if (value === null || value.trim() === "") return NodeFilter.FILTER_REJECT;
					if (skippedTextNode(node)) return NodeFilter.FILTER_REJECT;
					return NodeFilter.FILTER_ACCEPT;
				},
			});
			let node = walker.nextNode();
			while (node !== null && results.length < FIND_MAX_MATCHES) {
				if (skip !== null && skip.has(node)) {
					node = walker.nextNode();
					continue;
				}
				const text = node.nodeValue === null ? "" : node.nodeValue;
				const hit = matcher(text);
				if (hit !== null && hit !== undefined) {
					results.push(buildMatch(node, text, hit.spans, hit.score === undefined ? 900 : hit.score, hit.near === true));
				}
				node = walker.nextNode();
			}
			return results;
		}

		/**
		 * 扫描当前会话已渲染的文本：精确命中（文档顺序）在前，开了「模糊匹配」时
		 * 再把「字与字之间最多隔 {@link FUZZY_MAX_GAP} 个字符」的近似命中拼在后面
		 * （按分数排序，已精确命中的节点跳过）。
		 * @param query - 用户输入（空格分词，每个词都要命中同一节点）。
		 * @param fuzzy - 「模糊匹配」开关的当前值。
		 * @param flags - 区分大小写 / 整词 / 正则。
		 */
		function searchConversation(query, fuzzy, flags) {
			const root = transcriptRoot();
			const compiled = compileFindQuery(query, flags);
			if (root === null || compiled.invalid) return [];
			if (compiled.regex !== null) {
				return collectNodes(
					root,
					(text) => {
						const spans = regexSpans(text, compiled.regex, compiled.flags);
						return spans === null ? null : { spans, score: 900, near: false };
					},
					null,
				);
			}
			const tokens = compiled.tokens;
			if (tokens.length === 0) return [];
			const exact = collectNodes(
				root,
				(text) => {
					const spans = exactSpans(text, tokens, compiled.flags);
					return spans === null ? null : { spans, score: 900, near: false };
				},
				null,
			);
			if (fuzzy !== true) return exact;
			const matched = new Set(exact.map((match) => match.node));
			const near = collectNodes(
				root,
				(text) => {
					const hit = fuzzySpans(text, tokens, compiled.flags);
					return hit === null ? null : { spans: hit.spans, score: hit.score, near: true };
				},
				matched,
			);
			if (near.length === 0) return exact;
			near.sort((left, right) => right.score - left.score);
			return [...exact, ...near];
		}

		/** 事件消息内容里可搜索的文本（正文 + 推理）。 */
		function contentTextOf(content) {
			if (!Array.isArray(content)) return "";
			const parts = [];
			for (const block of content) {
				if (block === null || typeof block !== "object") continue;
				if ((block.type === "text" || block.type === "reasoning") && typeof block.text === "string") {
					parts.push(block.text);
				}
			}
			return parts.join("\n");
		}

		/**
		 * 把会话事件窗口折成可搜索记录：每条记录带来源角色、轮次、工具名。
		 * 覆盖折叠内容、推理、工具调用参数与工具结果，比只扫已渲染 DOM 更完整。
		 * @param entries - SessionEventLikeEntry[]。
		 */
		function recordsFromEvents(entries) {
			const records = [];
			let turn = null;
			const toolNames = new Map();
			const push = (kind, text, extra) => {
				const value = collapseWhitespace(String(text === null || text === undefined ? "" : text)).trim();
				if (value === "") return;
				records.push({ kind, text: value, turn, tool: "", seq: null, ...extra });
			};
			for (const entry of Array.isArray(entries) ? entries : []) {
				if (entry === null || entry === undefined || entry.type !== "event") continue;
				const event = entry.event;
				if (event === null || event === undefined || typeof event.type !== "string") continue;
				const data = event.data !== null && typeof event.data === "object" ? event.data : {};
				if (event.type === "turn/start" && typeof data.turn === "number") {
					turn = data.turn;
					continue;
				}
				if (event.type === "user/message") {
					const message =
						data.message !== undefined && data.message !== null && Array.isArray(data.message.content)
							? data.message
							: data;
					const source = message.source !== null && typeof message.source === "object" ? message.source : null;
					const kind = source !== null && source.kind === "user" ? "user" : "context";
					push(kind, contentTextOf(message.content), { seq: event.seq });
					continue;
				}
				if (event.type === "developer/message") {
					const message = data.message !== null && typeof data.message === "object" ? data.message : {};
					push("context", contentTextOf(message.content), {
						turn: typeof data.turn === "number" ? data.turn : turn,
						seq: event.seq,
					});
					continue;
				}
				if (event.type === "assistant/message") {
					const message = data.message !== null && typeof data.message === "object" ? data.message : {};
					const at = typeof data.turn === "number" ? data.turn : turn;
					const step = typeof data.step === "number" ? data.step : null;
					for (const block of Array.isArray(message.content) ? message.content : []) {
						if (block === null || typeof block !== "object") continue;
						if (block.type === "reasoning" && typeof block.text === "string") {
							push("reasoning", block.text, { turn: at, seq: event.seq, step });
						} else if (block.type === "text" && typeof block.text === "string") {
							push("assistant", block.text, { turn: at, seq: event.seq, step });
						}
					}
					continue;
				}
				if (event.type === "tool/call") {
					const name = typeof data.name === "string" ? data.name : "";
					if (name !== "" && data.callId !== undefined && data.callId !== null) {
						toolNames.set(String(data.callId), name);
					}
					const args = typeof data.arguments === "string" ? data.arguments : "";
					push("toolCall", name + (args === "" ? "" : "\n" + args), {
						turn: typeof data.turn === "number" ? data.turn : turn,
						tool: name,
						seq: event.seq,
					});
					continue;
				}
				if (event.type === "tool/result") {
					const message = data.message !== null && typeof data.message === "object" ? data.message : {};
					const callId =
						message.toolCallId !== undefined && message.toolCallId !== null
							? String(message.toolCallId)
							: "";
					const name = callId !== "" && toolNames.has(callId) ? toolNames.get(callId) : "";
					let text = contentTextOf(message.content);
					const reason =
						data.error !== null &&
						typeof data.error === "object" &&
						typeof data.error.reason === "string"
							? data.error.reason
							: "";
					if (reason !== "") text = text === "" ? reason : text + "\n" + reason;
					push("toolResult", text, {
						turn: typeof data.turn === "number" ? data.turn : turn,
						tool: name,
						seq: event.seq,
					});
				}
			}
			return records;
		}

		/** 角色筛选是否接受该来源。DOM 的 tool 同时归到「工具调用 / 工具结果」，other 归到「上下文」。 */
		function recordRoleOk(kind, role) {
			if (role === undefined || role === null || role === "all") return true;
			if (role === "toolResult") return kind === "toolResult" || kind === "tool";
			if (role === "toolCall") return kind === "toolCall" || kind === "tool";
			if (role === "context") return kind === "context" || kind === "other";
			return kind === role;
		}

		/** 给事件命中找对应的 DOM 文本范围（用于高亮 / 滚动）；找不到就返回空。 */
		function domAnchorFor(record, compiled, fuzzy) {
			const root = transcriptRoot();
			if (root === null) return { ranges: [], anchor: null };
			const selector =
				record.turn !== null && record.turn !== undefined
					? '[data-chat-flow-key][data-chat-turn="' + String(record.turn) + '"]'
					: "[data-chat-flow-key]";
			const rows = Array.from(root.querySelectorAll(selector));
			const ranges = [];
			let anchor = null;
			for (const row of rows) {
				if (ranges.length >= 8) break;
				const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT, {
					acceptNode(node) {
						const value = node.nodeValue;
						if (value === null || value.trim() === "") return NodeFilter.FILTER_REJECT;
						if (skippedTextNode(node)) return NodeFilter.FILTER_REJECT;
						return NodeFilter.FILTER_ACCEPT;
					},
				});
				let node = walker.nextNode();
				while (node !== null && ranges.length < 8) {
					const text = node.nodeValue === null ? "" : node.nodeValue;
					if (recordRoleOk(describeNode(node).kind, record.kind)) {
						let spans = null;
						if (compiled.regex !== null) spans = regexSpans(text, compiled.regex, compiled.flags);
						else if (compiled.tokens.length > 0) {
							spans = exactSpans(text, compiled.tokens, compiled.flags);
							if (spans === null && fuzzy === true) {
								const near = fuzzySpans(text, compiled.tokens, compiled.flags);
								if (near !== null) spans = near.spans;
							}
						}
						if (spans !== null && spans.length > 0) {
							for (const [from, to] of spans) {
								const range = document.createRange();
								range.setStart(node, from);
								range.setEnd(node, to);
								ranges.push(range);
								if (anchor === null) anchor = range;
							}
						}
					}
					node = walker.nextNode();
				}
			}
			// 富文本兜底：单节点找不到时，把行内可见文本节点按块边界拼成一份文本，
			// 用与事件记录相同的 matcher 命中，再按 offset 映射回各节点的 Range。
			if (ranges.length === 0) {
				const blockTags = new Set([
					"ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "DD", "DIV", "DL", "DT",
					"FIGCAPTION", "FIGURE", "FOOTER", "FORM", "H1", "H2", "H3", "H4", "H5",
					"H6", "HEADER", "LI", "MAIN", "NAV", "OL", "P", "PRE", "SECTION", "TABLE",
					"TBODY", "TD", "TFOOT", "TH", "THEAD", "TR", "UL",
				]);
				for (const fallbackRow of rows) {
					const parts = [];
					const rowWalker = document.createTreeWalker(fallbackRow, NodeFilter.SHOW_TEXT, {
						acceptNode(node) {
							if (node.nodeValue === null) return NodeFilter.FILTER_REJECT;
							if (skippedTextNode(node)) return NodeFilter.FILTER_REJECT;
							if (!recordRoleOk(describeNode(node).kind, record.kind)) return NodeFilter.FILTER_REJECT;
							return NodeFilter.FILTER_ACCEPT;
						},
					});
					let combined = "";
					let previousBlock = null;
					let textNode = rowWalker.nextNode();
					while (textNode !== null) {
						let block = textNode.parentElement;
						while (block !== null && block !== fallbackRow && !blockTags.has(block.tagName)) {
							block = block.parentElement;
						}
						if (block === null) block = fallbackRow;
						if (previousBlock !== null && block !== previousBlock) combined += "\n";
						const value = textNode.nodeValue === null ? "" : textNode.nodeValue;
						parts.push({ node: textNode, start: combined.length, end: combined.length + value.length });
						combined += value;
						previousBlock = block;
						textNode = rowWalker.nextNode();
					}
					if (parts.length === 0) continue;
					let spans = null;
					if (compiled.regex !== null) {
						spans = regexSpans(combined, compiled.regex, compiled.flags);
					} else if (compiled.tokens.length > 0) {
						spans = exactSpans(combined, compiled.tokens, compiled.flags);
						if (spans === null && fuzzy === true) {
							const near = fuzzySpans(combined, compiled.tokens, compiled.flags);
							if (near !== null) spans = near.spans;
						}
					}
					if (spans === null) continue;
					const found = [];
					for (const [from, to] of spans) {
						for (const part of parts) {
							if (part.end <= from || part.start >= to) continue;
							const range = document.createRange();
							range.setStart(part.node, Math.max(from, part.start) - part.start);
							range.setEnd(part.node, Math.min(to, part.end) - part.start);
							if (range.startContainer !== range.endContainer || range.startOffset !== range.endOffset) {
								found.push(range);
							}
							if (found.length >= 8) break;
						}
						if (found.length >= 8) break;
					}
					if (found.length === 0) continue;
					ranges.push(...found);
					anchor = found[0];
					break;
				}
			}
			return { ranges, anchor };
		}

		function collectRecordMatches(records, matcher, skip, compiled, fuzzy) {
			const out = [];
			let anchored = 0;
			for (const record of records) {
				if (out.length >= FIND_MAX_MATCHES) break;
				if (skip !== null && skip.has(record)) continue;
				const hit = matcher(record.text);
				if (hit === null || hit === undefined) continue;
				let ranges = [];
				let anchor = null;
				if (anchored < 20) {
					const dom = domAnchorFor(record, compiled, fuzzy);
					ranges = dom.ranges;
					anchor = dom.anchor;
					anchored += 1;
				}
				out.push({
					kind: record.kind,
					tool: record.tool,
					turn: record.turn,
					folded: false,
					near: hit.near === true,
					ranges,
					anchor,
					segments: snippetSegments(record.text, hit.spans),
					score: hit.score === undefined ? 900 : hit.score,
					eventBased: true,
					seq: record.seq,
					record,
				});
			}
			return out;
		}

		/** 在当前会话的整段事件记录里搜（精确优先，模糊补充）。 */
		function searchRecords(records, query, fuzzy, flags, role) {
			const compiled = compileFindQuery(query, flags);
			if (compiled.invalid) return [];
			const candidates = records.filter((record) => recordRoleOk(record.kind, role));
			if (compiled.regex !== null) {
				return collectRecordMatches(
					candidates,
					(text) => {
						const spans = regexSpans(text, compiled.regex, compiled.flags);
						return spans === null ? null : { spans, score: 900, near: false };
					},
					null,
					compiled,
					fuzzy,
				);
			}
			const tokens = compiled.tokens;
			if (tokens.length === 0) return [];
			const exact = collectRecordMatches(
				candidates,
				(text) => {
					const spans = exactSpans(text, tokens, compiled.flags);
					return spans === null ? null : { spans, score: 900, near: false };
				},
				null,
				compiled,
				fuzzy,
			);
			if (fuzzy !== true) return exact;
			const matched = new Set(exact.map((match) => match.record));
			const near = collectRecordMatches(
				candidates.filter((record) => !matched.has(record)),
				(text) => {
					const hit = fuzzySpans(text, tokens, compiled.flags);
					return hit === null ? null : { spans: hit.spans, score: hit.score, near: true };
				},
				null,
				compiled,
				fuzzy,
			);
			if (near.length === 0) return exact;
			near.sort((left, right) => right.score - left.score);
			return [...exact, ...near];
		}

		/** 事件窗口折叠结果按窗口对象缓存：输入每个字不必重折一遍整段对话。 */
		let recordCacheEntries = null;
		let recordCacheValue = null;

		function recordsOf(entries) {
			if (entries === recordCacheEntries && recordCacheValue !== null) return recordCacheValue;
			recordCacheEntries = entries;
			recordCacheValue = recordsFromEvents(entries);
			return recordCacheValue;
		}

		/** 轮次排序键：没有轮次信息的命中放在最后。 */
		function turnOrderOf(match) {
			if (match.turn === null || match.turn === undefined || match.turn === "") {
				return Number.POSITIVE_INFINITY;
			}
			const value = Number(match.turn);
			return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
		}

		/** 按轮次稳定排序：同轮内保持精确命中在前、近似命中在后。 */
		function sortMatchesByTurn(matches) {
			return matches
				.map((match, index) => ({ match, index }))
				.sort((left, right) => {
					const a = turnOrderOf(left.match);
					const b = turnOrderOf(right.match);
					if (a !== b) return a - b;
					return left.index - right.index;
				})
				.map((item) => item.match);
		}

		/** 当前会话搜索入口：有事件窗口就搜整段对话，没有就退回已渲染 DOM。 */
		function searchCurrent(sessionId, query, fuzzy, flags, role) {
			const entries =
				sessionEventReader !== null && typeof sessionId === "string"
					? sessionEventReader(sessionId)
					: null;
			const records = entries !== null && entries !== undefined ? recordsOf(entries) : null;
			let found;
			if (records !== null && records.length > 0) {
				found = searchRecords(records, query, fuzzy, flags, role);
			} else {
				found = searchConversation(query, fuzzy, flags);
				if (role !== undefined && role !== null && role !== "all") {
					found = found.filter((match) => recordRoleOk(match.kind, role));
				}
			}
			return sortMatchesByTurn(found.slice(0, FIND_MAX_MATCHES));
		}

		function rowOf(range) {
			const element =
				range.startContainer.nodeType === Node.ELEMENT_NODE
					? range.startContainer
					: range.startContainer.parentElement;
			return element === null ? null : element.closest("[data-chat-flow-key]");
		}

		function scrollToRange(range) {
			const root = transcriptRoot();
			if (root === null) return;
			if (typeof range.getBoundingClientRect !== "function") return;
			const box = root.getBoundingClientRect();
			let rect = range.getBoundingClientRect();
			if (rect.width === 0 && rect.height === 0) {
				const row = rowOf(range);
				if (row === null) return;
				rect = row.getBoundingClientRect();
				if (rect.width === 0 && rect.height === 0) return;
			}
			const margin = 96;
			if (rect.top >= box.top + margin && rect.bottom <= box.bottom - margin) return;
			const top = root.scrollTop + (rect.top - box.top) - box.height * 0.32;
			root.scrollTop = Math.max(0, top);
		}

		/** 命中折叠内容时先让宿主展开（beforematch 是它自己的展开入口），再滚过去。 */
		function revealAndScroll(range) {
			if (range === null || range === undefined) return;
			const element =
				range.startContainer.nodeType === Node.ELEMENT_NODE
					? range.startContainer
					: range.startContainer.parentElement;
			const folded = [];
			let node = element;
			while (node !== null && node !== document.body) {
				if (node.getAttribute !== undefined && node.getAttribute("hidden") === "until-found") {
					folded.push(node);
				}
				node = node.parentElement;
			}
			if (folded.length === 0) {
				scrollToRange(range);
				return;
			}
			for (const target of folded) {
				try {
					target.dispatchEvent(new Event("beforematch", { bubbles: true, cancelable: true }));
				} catch (error) {
					/* 展开失败就只滚动到卡片本身 */
				}
			}
			window.requestAnimationFrame(() => {
				window.requestAnimationFrame(() => scrollToRange(range));
			});
		}

		/**
		 * 折叠的推理（ReasoningRow）收起时只渲染首行摘要，正文要点标题行才会挂载。
		 * 事件窗口却能搜到完整正文，所以点击推理结果时按事件里的 turn/step 找目标行并展开。
		 */
		const reasoningExpansionRuns = new WeakMap();

		function reasoningRowsFor(record) {
			const root = transcriptRoot();
			if (root === null) return [];
			const turn = record.turn === null || record.turn === undefined ? null : String(record.turn);
			if (turn === null) return [];
			const rows = Array.from(root.querySelectorAll('[data-chat-flow-key][data-chat-turn="' + turn + '"]'));
			let candidates = rows.filter(
				(row) =>
					row.getAttribute("data-chat-flow-kind") === "assistant-step" &&
					row.getAttribute("data-chat-group-part") === "reasoning",
			);
			if (candidates.length === 0) {
				candidates = rows.filter(
					(row) =>
						row.getAttribute("data-chat-group-key") === null &&
						row.querySelector("[data-turn-process-inline]") !== null,
				);
			}
			if (record.step !== null && record.step !== undefined) {
				const suffix = turn + ":" + String(record.step);
				const keyed = candidates.filter((row) => {
					const key = row.getAttribute("data-chat-node-key");
					return key !== null && key.endsWith(suffix);
				});
				if (keyed.length > 0) return keyed;
			}
			return candidates;
		}

		function collapsedReasoningHeaders(record) {
			const headers = [];
			for (const row of reasoningRowsFor(record)) {
				const roots = Array.from(row.querySelectorAll('[data-variant="think"]'));
				if (roots.length > 0) {
					for (const root of roots) {
						const header = root.querySelector('[data-disclosure-row]');
						if (header !== null && header.getAttribute("aria-expanded") === "false") headers.push(header);
					}
				} else {
					for (const header of row.querySelectorAll('[data-disclosure-row][aria-expanded="false"]')) {
						headers.push(header);
					}
				}
			}
			return headers;
		}

		function waitForReasoningPaint() {
			return new Promise((resolve) => {
				if (typeof window.requestAnimationFrame === "function") {
					window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
				} else {
					window.setTimeout(resolve, 30);
				}
			});
		}

		async function expandReasoning(headers) {
			const runs = [];
			for (const header of headers) {
				if (header.getAttribute("aria-expanded") !== "false") continue;
				let run = reasoningExpansionRuns.get(header);
				if (run === undefined) {
					run = (async () => {
						try {
							header.click();
						} catch (error) {
							/* 无法点击就继续查看其它推理行 */
						}
						await waitForReasoningPaint();
					})();
					reasoningExpansionRuns.set(header, run);
					run.then(
						() => {
							if (reasoningExpansionRuns.get(header) === run) reasoningExpansionRuns.delete(header);
						},
						() => {
							if (reasoningExpansionRuns.get(header) === run) reasoningExpansionRuns.delete(header);
						},
					);
				}
				runs.push(run);
			}
			await Promise.all(runs);
		}

		/** 键盘移动全局结果时，让选中行在结果列表里可见。 */
		function revealGlobalRow(index) {
			const panel = document.querySelector("body > .ctk-panel");
			if (panel === null) return;
			const rows = panel.querySelectorAll(".ctk-row");
			const row = rows[index];
			if (row === undefined) return;
			if (typeof row.scrollIntoView === "function") {
				try {
					row.scrollIntoView({ block: "nearest" });
				} catch (error) {
					/* 不支持 scrollIntoView 就保持原地 */
				}
			}
		}

		function roleLabel(t, match) {
			if (match.kind === "user") return { text: t("role.user"), tone: "user" };
			if (match.kind === "assistant") return { text: t("role.assistant"), tone: "assistant" };
			if (match.kind === "reasoning") return { text: t("role.reasoning"), tone: "assistant" };
			if (match.kind === "toolCall") {
				return {
					text: match.tool === "" ? t("role.toolCall") : t("role.toolCall") + " · " + match.tool,
					tone: "tool",
				};
			}
			if (match.kind === "toolResult") {
				return {
					text: match.tool === "" ? t("role.toolResult") : t("role.toolResult") + " · " + match.tool,
					tone: "tool",
				};
			}
			if (match.kind === "tool") {
				return { text: match.tool === "" ? t("role.tool") : match.tool, tone: "tool" };
			}
			if (match.kind === "context") return { text: t("role.context"), tone: "other" };
			return { text: t("role.other"), tone: "other" };
		}

		/** 订阅会话列表快照（全局搜索里把 sessionId 解析成标题）。 */
		function useSessionsSnapshot(source) {
			const [snapshot, setSnapshot] = React.useState(() => {
				try {
					return source !== null && source !== undefined && typeof source.getSnapshot === "function"
						? source.getSnapshot()
						: null;
				} catch (error) {
					return null;
				}
			});
			React.useEffect(() => {
				if (source === null || source === undefined || typeof source.subscribe !== "function") {
					return undefined;
				}
				const read = () => {
					try {
						setSnapshot(source.getSnapshot());
					} catch (error) {
						/* 忽略 */
					}
				};
				read();
				return source.subscribe(read);
			}, [source]);
			return snapshot;
		}

		function sessionTitleOf(snapshot, id) {
			const rows = snapshot !== null && snapshot !== undefined ? snapshot.byId : undefined;
			const row = rows !== undefined && rows !== null ? rows[id] : undefined;
			if (row === null || row === undefined) return String(id);
			const title = row.displayTitle !== undefined ? row.displayTitle : row.title;
			return typeof title === "string" && title !== "" ? title : String(id);
		}

		/** 把一段文本里和查询相同的片段标成 <mark>（跟着大小写 / 整词 / 正则选项走）。 */
		function markQuery(text, query, flags) {
			const source = String(text === null || text === undefined ? "" : text);
			const compiled = compileFindQuery(query, flags);
			if (compiled.invalid || source === "") return [source];
			let spans = null;
			if (compiled.regex !== null) spans = regexSpans(source, compiled.regex, compiled.flags);
			else if (compiled.tokens.length > 0) spans = exactSpans(source, compiled.tokens, compiled.flags);
			if (spans === null || spans.length === 0) return [source];
			const parts = [];
			let cursor = 0;
			for (const [from, to] of spans) {
				if (from > cursor) parts.push(source.slice(cursor, from));
				parts.push(h("mark", { key: "gmark-" + from }, source.slice(from, to)));
				cursor = to;
			}
			if (cursor < source.length) parts.push(source.slice(cursor));
			return parts;
		}

		/** 把宿主会话搜索的失败转成可读信息；部署把全文索引关掉时标记 disabled。 */
		function describeSessionSearchError(error, t) {
			const raw =
				error !== null && error !== undefined && typeof error.message === "string"
					? error.message
					: error === null || error === undefined
						? ""
						: String(error);
			if (/search is disabled|SESSION_QUERY_SEARCH_DISABLED|openAt/i.test(raw)) {
				return { disabled: true, message: t("global.disabled") };
			}
			return { disabled: false, message: raw !== "" ? raw : t("global.error") };
		}

		function FindPanel(props) {
			const t = React.useMemo(() => translator(props.bind), [props.bind]);
			const settings = useSettings();
			const [query, setQuery] = React.useState(() =>
				props.request !== undefined && typeof props.request.query === "string" ? props.request.query : "",
			);
			const [matches, setMatches] = React.useState([]);
			const [current, setCurrent] = React.useState(0);
			const [scan, setScan] = React.useState(0);
			const [box, setBox] = React.useState(() => panelBox(readFindHeight()));
			const [resizing, setResizing] = React.useState(false);
			const [paging, setPaging] = React.useState(false);
			const [mode, setMode] = React.useState(() =>
				props.request !== undefined && props.request.mode === "global" ? "global" : "session",
			);
			const [searching, setSearching] = React.useState(false);
			const [globalRows, setGlobalRows] = React.useState([]);
			const [globalMore, setGlobalMore] = React.useState(false);
			const [globalError, setGlobalError] = React.useState("");
			const [titleOnly, setTitleOnly] = React.useState(false);
			const [scope, setScope] = React.useState(() => (mode === "global" ? "all" : "content"));
			const [flags, setFlags] = React.useState(() => readFindFlags());
			const [recent, setRecent] = React.useState(() => readRecentQueries());
			const [roleFilter, setRoleFilter] = React.useState("all");
			const [globalCurrent, setGlobalCurrent] = React.useState(0);
			const modeRef = React.useRef(mode);
			const requestSeq = props.request !== undefined ? props.request.seq : 0;
			const sessionsState = useSessionsSnapshot(props.sessionList);
			const compiled = React.useMemo(() => compileFindQuery(query, flags), [query, flags]);

			modeRef.current = mode;
			const scopeRef = React.useRef(scope);
			const flagsRef = React.useRef(flags);
			scopeRef.current = scope;
			flagsRef.current = flags;
			const roleRef = React.useRef(roleFilter);
			roleRef.current = roleFilter;

			const inputRef = React.useRef(null);
			const gripRef = React.useRef(null);
			const pagingRef = React.useRef(false);
			const searchingRef = React.useRef(false);
			const autoPagedRef = React.useRef("");
			const heightRef = React.useRef(box.height);
			const queryRef = React.useRef("");
			const matchesRef = React.useRef([]);
			const currentRef = React.useRef(0);
			const locateTokenRef = React.useRef(0);
			const globalCurrentRef = React.useRef(0);
			const globalEntriesRef = React.useRef([]);
			const globalMoveRef = React.useRef(null);

			heightRef.current = box.height;

			/** 把一次查询记进「最近搜索」（去重、最新在前，最多 FIND_RECENT_MAX 条）。 */
			const rememberQuery = React.useCallback((value) => {
				const next = value === null || value === undefined ? "" : String(value).trim();
				if (next === "") return;
				setRecent((previous) => {
					const updated = [next, ...previous.filter((item) => item !== next)].slice(0, FIND_RECENT_MAX);
					writeRecentQueries(updated);
					return updated;
				});
			}, []);

			/** 关闭面板前记下当前查询。 */
			const closePanel = React.useCallback(() => {
				rememberQuery(queryRef.current);
				props.onClose();
			}, [props.onClose, rememberQuery]);

			const applyResults = React.useCallback((found, index) => {
				matchesRef.current = found;
				currentRef.current = index;
				setMatches(found);
				setCurrent(index);
				paintHighlights(found, index);
			}, []);

			/**
			 * 往更早的历史翻页（宿主的 inputActions.loadOlder），每翻一页等 DOM 长出来。
			 * onPage 每翻出一页就调用一次；返回 true 表示已经拿到结果，提前停止翻页。
			 * @param pages - 最多翻几页。
			 * @param onPage - 每页之后的回调（可选）。
			 * @returns 是否真的拉到了新内容。
			 */
			const pageHistory = React.useCallback(
				async (pages, onPage) => {
					const loadOlder = props.inputActions === undefined ? undefined : props.inputActions.loadOlder;
					if (typeof loadOlder !== "function" || pagingRef.current) return false;
					const historySize = () => {
						let size = document.querySelectorAll("[data-chat-flow-key]").length;
						if (sessionEventReader !== null && typeof props.sessionId === "string") {
							try {
								const entries = sessionEventReader(props.sessionId);
								if (Array.isArray(entries)) size += entries.length;
							} catch (error) {
								/* 读不到事件窗口就只按 DOM 增长判断 */
							}
						}
						return size;
					};
					pagingRef.current = true;
					setPaging(true);
					let pulled = 0;
					try {
						for (let index = 0; index < pages; index += 1) {
							const before = historySize();
							await loadOlder();
							await new Promise((resolve) => window.setTimeout(resolve, 160));
							const after = historySize();
							const gained = Math.max(0, after - before);
							pulled += gained;
							if (after <= before) break;
							if (typeof onPage === "function" && onPage(gained) === true) break;
						}
					} catch (error) {
						/* 没有更多历史或宿主拒绝：当作翻到底 */
					}
					pagingRef.current = false;
					setPaging(false);
					return pulled > 0;
				},
				[props.inputActions, props.sessionId],
			);

			const setBusy = React.useCallback((value) => {
				searchingRef.current = value;
				setSearching(value);
			}, []);

			const search = React.useCallback(
				(reset) => {
					if (modeRef.current === "global") return;
					const text = queryRef.current;
					if (text.trim() === "") {
						applyResults([], 0);
						clearHighlights();
						setBusy(false);
						return;
					}
					if (scopeRef.current === "directory" || compileFindQuery(text, flagsRef.current).invalid) {
						applyResults([], 0);
						clearHighlights();
						setBusy(false);
						return;
					}
					const found = searchCurrent(
						props.sessionId,
						text,
						getSettings().fuzzy,
						flagsRef.current,
						roleRef.current,
					);
					const index = reset
						? 0
						: Math.min(currentRef.current, Math.max(found.length - 1, 0));
					applyResults(found, index);
					if (found.length > 0 && reset) {
						revealAndScroll(found[index].anchor);
						setBusy(false);
						return;
					}
					// 一条都没搜到：自动往更早的历史翻页，每翻一页就重扫一遍、找到就立刻显示
					if (reset && found.length === 0 && autoPagedRef.current !== text) {
						autoPagedRef.current = text;
						pageHistory(3, (gained) => {
							if (gained <= 0) return false;
							if (queryRef.current !== text) return true;
							const more = searchCurrent(
								props.sessionId,
								text,
								getSettings().fuzzy,
								flagsRef.current,
								roleRef.current,
							);
							if (more.length === 0) return false;
							// 分批展示：这一页找到的就先摆出来，不等剩下两页
							applyResults(more, 0);
							revealAndScroll(more[0].anchor);
							return true;
						}).then(() => {
							if (modeRef.current !== "global" && queryRef.current === text) setBusy(false);
						});
						return;
					}
					setBusy(false);
				},
				[applyResults, pageHistory, props.sessionId, setBusy],
			);

			const goTo = React.useCallback((index) => {
				const found = matchesRef.current;
				if (found.length === 0) return;
				rememberQuery(queryRef.current);
				const next = ((index % found.length) + found.length) % found.length;
				const match = found[next];
				const locateToken = ++locateTokenRef.current;
				const queryAtClick = queryRef.current;
				const locate = (target) => {
					if (target === undefined || target.record === undefined) return;
					const compiled = compileFindQuery(queryRef.current, flagsRef.current);
					if (compiled.invalid) return;
					const dom = domAnchorFor(target.record, compiled, getSettings().fuzzy);
					target.ranges = dom.ranges;
					target.anchor = dom.anchor;
				};
				// 事件命中的 DOM 锚点最多预先算 20 条；选中后面的结果时按需补算，保证高亮与滚动。
				if (
					match !== undefined &&
					match.eventBased === true &&
					(match.anchor === null || match.anchor === undefined) &&
					match.record !== undefined
				) {
					locate(match);
				}
				const reasoningHeaders =
					match !== undefined &&
					match.record !== undefined &&
					match.record.kind === "reasoning"
						? collapsedReasoningHeaders(match.record)
						: [];
				currentRef.current = next;
				setCurrent(next);
				paintHighlights(found, next);
				if (reasoningHeaders.length > 0) {
					// 推理正文在收起时不挂载，等宿主完成展开后再重算锚点；期间用户切结果则作废。
					expandReasoning(reasoningHeaders).then(() => {
						if (locateTokenRef.current !== locateToken) return;
						if (currentRef.current !== next) return;
						if (matchesRef.current[next] !== match) return;
						if (queryRef.current !== queryAtClick) return;
						locate(match);
						paintHighlights(matchesRef.current, next);
						revealAndScroll(match.anchor);
					});
					return;
				}
				revealAndScroll(match === undefined ? null : match.anchor);
			}, [rememberQuery]);

			const step = React.useCallback(
				(delta) => {
					if (modeRef.current === "global") {
						if (typeof globalMoveRef.current === "function") globalMoveRef.current(delta);
						return;
					}
					goTo(currentRef.current + delta);
				},
				[goTo],
			);

			/**
			 * 点全局结果：打开那个会话，并把关键词带过去。
			 * 目标会话的头部挂载后，用带 sessionId 的 FIND_EVENT_OPEN 通知它自动打开本地搜索。
			 */
			const openGlobalResult = (item) => {
				if (typeof props.openSession !== "function") return;
				const target = item.sessionId;
				pendingFindQuery = query;
				closePanel();
				props.openSession(target);
				for (const delay of [450, 1100, 2000]) {
					window.setTimeout(() => {
						if (pendingFindQuery === null) return;
						window.dispatchEvent(
							new CustomEvent(FIND_EVENT_OPEN, {
								detail: { fromPending: true, sessionId: target },
							}),
						);
					}, delay);
				}
			};

			React.useEffect(() => {
				const element = inputRef.current;
				if (element !== null) {
					element.focus({ preventScroll: true });
					element.select();
				}
			}, []);

			React.useEffect(() => {
				return () => {
					clearHighlights();
					document.documentElement.classList.remove(DRAG_ROOT_CLASS);
				};
			}, []);

			// 面板再次被唤起（Ctrl+F / Ctrl+Shift+F / 从全局结果跳转 / 引用点击）时，按请求切换模式与查询
			React.useEffect(() => {
				if (requestSeq === 0 || props.request === undefined) return;
				const next = props.request;
				const quoteSearch = next.intent === "quote";
				setMode(next.mode === "global" ? "global" : "session");
				if (quoteSearch) {
					// 引用点击先保证结果不会被之前的范围 / 角色 / 正则挡住
					setScope("content");
					setRoleFilter("all");
					setFlags((previous) =>
						previous.regex === true || previous.wholeWord === true
							? { ...previous, regex: false, wholeWord: false }
							: previous,
					);
				}
				if (typeof next.query === "string" && next.query !== "") setQuery(next.query);
				if (quoteSearch) {
					const focus = () => {
						const element = inputRef.current;
						if (element !== null) {
							element.focus({ preventScroll: true });
							element.select();
						}
					};
					if (typeof window.requestAnimationFrame === "function") {
						window.requestAnimationFrame(focus);
					} else {
						window.setTimeout(focus, 0);
					}
				}
			}, [requestSeq]);

			React.useEffect(() => {
				queryRef.current = query;
				currentFindQuery = query;
				if (mode === "global") return undefined;
				setBusy(query.trim() !== "");
				const timer = window.setTimeout(() => search(true), 140);
				return () => window.clearTimeout(timer);
			}, [query, mode, search, flags, scope, roleFilter]);

			React.useEffect(() => {
				currentFindMode = mode;
			}, [mode]);

			React.useEffect(() => {
				globalCurrentRef.current = 0;
				setGlobalCurrent(0);
			}, [mode, query, scope, flags]);

			// 事件窗口变化（新的消息、翻到更早的历史）时重扫当前会话的整段对话
			React.useEffect(() => {
				if (mode !== "session" || typeof props.sessionId !== "string") return undefined;
				if (typeof sessionEventSubscribe !== "function") return undefined;
				const off = sessionEventSubscribe(props.sessionId, () => {
					setScan((value) => value + 1);
				});
				return typeof off === "function" ? off : undefined;
			}, [mode, props.sessionId]);

			React.useEffect(() => {
				if (scan === 0) return undefined;
				const timer = window.setTimeout(() => search(false), 160);
				return () => window.clearTimeout(timer);
			}, [scan, search]);

			// 全局搜索：一次搜所有会话（宿主 sessions.search），防抖 + 可取消
			React.useEffect(() => {
				if (mode !== "global") return undefined;
				applyResults([], 0);
				clearHighlights();
				const text = query.trim();
				setGlobalError("");
				// 新查询先清掉上一次的内容结果；标题匹配会立刻显示出来（见 body）
				setGlobalRows([]);
				setGlobalMore(false);
				if (text === "") {
					setTitleOnly(false);
					setBusy(false);
					return undefined;
				}
				if (scope === "directory" || compileFindQuery(query, flags).invalid) {
					setTitleOnly(false);
					setBusy(false);
					return undefined;
				}
				// 正则表达式无法转成宿主索引的查询：内容部分不查，只在标题 / 路径里走正则
				if (flags.regex === true) {
					setTitleOnly(false);
					setBusy(false);
					return undefined;
				}
				const perform = props.searchSessions;
				if (typeof perform !== "function") {
					// 宿主没给搜索服务：退回按标题匹配
					setGlobalRows([]);
					setGlobalMore(false);
					setTitleOnly(true);
					setBusy(false);
					return undefined;
				}
				const controller = new AbortController();
				setBusy(true);
				const timer = window.setTimeout(() => {
					let pending;
					try {
						pending = perform(text, controller.signal);
					} catch (error) {
						pending = Promise.reject(error);
					}
					Promise.resolve(pending)
						.then((result) => {
							if (controller.signal.aborted) return;
							if (result !== null && result !== undefined && result.ok === true) {
								const value =
									result.value !== undefined && result.value !== null ? result.value : {};
								setGlobalRows(Array.isArray(value.items) ? value.items : []);
								setGlobalMore(value.hasMore === true);
								setGlobalError("");
								setTitleOnly(false);
							} else {
								const failure = describeSessionSearchError(
									result !== null && result !== undefined ? result.error : null,
									t,
								);
								setGlobalRows([]);
								setGlobalMore(false);
								setTitleOnly(failure.disabled);
								setGlobalError(failure.disabled ? "" : failure.message);
							}
							setBusy(false);
						})
						.catch((error) => {
							if (controller.signal.aborted) return;
							const failure = describeSessionSearchError(error, t);
							setGlobalRows([]);
							setGlobalMore(false);
							setTitleOnly(failure.disabled);
							setGlobalError(failure.disabled ? "" : failure.message);
							setBusy(false);
						});
				}, 260);
				return () => {
					window.clearTimeout(timer);
					controller.abort();
				};
			}, [mode, query, scope, flags, props.searchSessions, applyResults, setBusy, t]);

			// 目录（标题 / 路径）匹配：全局下一输入就立刻能显示，不用等宿主索引回来；
			// 当前会话模式只匹配当前会话自己的目录项。
			const titleMatches = React.useMemo(() => {
				if (scope === "content" || compiled.invalid) return [];
				const snapshot = sessionsState;
				const rows =
					snapshot !== null && snapshot !== undefined && snapshot.byId !== undefined
						? snapshot.byId
						: null;
				if (rows === null) return [];
				const itemOf = (id, row) => ({
					sessionId: id,
					updatedAt: typeof row.updatedAt === "number" ? row.updatedAt : 0,
					cwd: typeof row.cwd === "string" ? row.cwd : "",
				});
				const haystackOf = (row) =>
					[row.displayTitle, row.title, row.cwd]
						.filter((part) => typeof part === "string" && part !== "")
						.join("\n");
				if (mode === "session") {
					const id = props.sessionId;
					if (typeof id !== "string" || rows[id] === undefined || rows[id] === null) return [];
					return queryMatchesText(compiled, haystackOf(rows[id])) ? [itemOf(id, rows[id])] : [];
				}
				const ids = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(rows);
				const out = [];
				for (const id of ids) {
					const row = rows[id];
					if (row === null || row === undefined) continue;
					if (!queryMatchesText(compiled, haystackOf(row))) continue;
					out.push(itemOf(id, row));
				}
				out.sort((left, right) => right.updatedAt - left.updatedAt);
				return out.slice(0, 50);
			}, [compiled, mode, props.sessionId, scope, sessionsState]);

			// 模糊匹配开关变了就重算（开关在设置页，面板可能开着）
			React.useEffect(() => {
				if (queryRef.current.trim() === "") return undefined;
				const timer = window.setTimeout(() => search(true), 120);
				return () => window.clearTimeout(timer);
			}, [settings.fuzzy, search]);

			React.useEffect(() => {
				const surface = transcriptRoot();
				if (surface === null) return undefined;
				let timer = 0;
				const observer = new MutationObserver(() => {
					window.clearTimeout(timer);
					timer = window.setTimeout(() => setScan((value) => value + 1), 260);
				});
				observer.observe(surface, { childList: true, subtree: true, characterData: true });
				return () => {
					window.clearTimeout(timer);
					observer.disconnect();
				};
			}, []);

			React.useEffect(() => {
				const update = () =>
					setBox((previous) => {
						const next = panelBox(heightRef.current);
						return next.height === previous.height &&
							next.left === previous.left &&
							next.top === previous.top &&
							next.width === previous.width
							? previous
							: next;
					});
				update();
				window.addEventListener("resize", update);
				let observer = null;
				const surface = transcriptRoot();
				if (surface !== null && typeof ResizeObserver === "function") {
					observer = new ResizeObserver(update);
					observer.observe(surface);
				}
				return () => {
					window.removeEventListener("resize", update);
					if (observer !== null) observer.disconnect();
				};
			}, []);

			const applyPanelHeight = React.useCallback((value, commit) => {
				const next = Math.min(clampFindHeight(value), box.maxHeight);
				heightRef.current = next;
				setBox((previous) => (previous.height === next ? previous : { ...previous, height: next }));
				if (commit) writeNumber(FIND_HEIGHT_KEY, next);
			}, [box.maxHeight]);

			const toggleCollapse = () => {
				applyPanelHeight(toggleFindCollapsed(heightRef.current), true);
			};

			const drag = useVerticalDrag({
				ref: gripRef,
				direction: 1,
				step: FIND_STEP,
				readStart: () => heightRef.current,
				clamp: (value) => Math.min(clampFindHeight(value), box.maxHeight),
				onPreview: (value) => applyPanelHeight(value, false),
				onCommit: (value) => applyPanelHeight(value, true),
				onReset: () => applyPanelHeight(FIND_DEFAULT_H, true),
				onToggle: toggleCollapse,
				onActiveChange: setResizing,
			});

			const onInputKeyDown = (event) => {
				if (event.isComposing) return;
				const key = event.key;
				if (key === "Enter") {
					event.preventDefault();
					if (modeRef.current === "global") {
						const entries = globalEntriesRef.current;
						if (Array.isArray(entries) && entries.length > 0) {
							const entry = entries[Math.min(globalCurrentRef.current, entries.length - 1)];
							if (entry !== undefined) {
								rememberQuery(queryRef.current);
								openGlobalResult(entry.item);
							}
						}
						return;
					}
					rememberQuery(queryRef.current);
					step(event.shiftKey ? -1 : 1);
					return;
				}
				if (key === "ArrowDown") {
					event.preventDefault();
					step(1);
					return;
				}
				if (key === "ArrowUp") {
					event.preventDefault();
					step(-1);
					return;
				}
				if (key === "Escape") {
					event.preventDefault();
					event.stopPropagation();
					closePanel();
				}
			};

			const onRootKeyDown = (event) => {
				if (event.key !== "Escape") return;
				event.preventDefault();
				event.stopPropagation();
				closePanel();
			};

			// 目录（标题 / 路径）行：全局点它打开会话并带查询过去；当前会话里点它直接收起面板
			const titleRowNode = (item, withTag, opener, navIndex) =>
				h(
					"button",
					{
						type: "button",
						key: "title-" + String(item.sessionId),
						className: "ctk-row",
						role: "option",
						"aria-selected": navIndex !== undefined ? navIndex === safeGlobal : undefined,
						"data-current": navIndex !== undefined && navIndex === safeGlobal ? "true" : "false",
						onClick: () => {
							if (navIndex !== undefined) {
								globalCurrentRef.current = navIndex;
								setGlobalCurrent(navIndex);
							}
							if (opener !== undefined) opener();
							else openGlobalResult(item);
						},
					},
					h(
						"span",
						{ className: "ctk-meta" },
						h(
							"span",
							{ className: "ctk-tag tone-session", key: "session" },
							sessionTitleOf(sessionsState, item.sessionId),
						),
						withTag ? h("span", { className: "ctk-tag", key: "kind" }, t("global.titleTag")) : null,
					),
					item.cwd !== ""
						? h("span", { className: "ctk-snippet" }, ...markQuery(item.cwd, query, flags))
						: null,
				);
			const showTitle = scope !== "content";
			const showContent = scope !== "directory";
			const currentTitleNode = (item) => titleRowNode(item, false, closePanel);
			const hostIds = new Set(showContent ? globalRows.map((item) => String(item.sessionId)) : []);
			const titleExtras = showTitle ? titleMatches.filter((item) => !hostIds.has(String(item.sessionId))) : [];

			// 全局结果里可键盘选中的行：顺序与 body 渲染一致（宿主结果在前，标题补充在后）
			let globalEntries = [];
			if (mode === "global" && query.trim() !== "" && !compiled.invalid) {
				if (scope === "directory") {
					globalEntries = titleMatches.map((item) => ({ type: "title", item }));
				} else if (titleOnly) {
					globalEntries = showTitle
						? titleMatches.map((item) => ({ type: "title", item }))
						: [];
				} else if (globalError === "") {
					globalEntries = [
						...globalRows.map((item) => ({ type: "host", item })),
						...titleExtras.map((item) => ({ type: "title", item })),
					];
				}
			}
			globalEntriesRef.current = globalEntries;
			const safeGlobal =
				globalEntries.length === 0 ? 0 : Math.min(globalCurrent, globalEntries.length - 1);
			globalCurrentRef.current = safeGlobal;
			globalMoveRef.current = (delta) => {
				const entries = globalEntriesRef.current;
				if (!Array.isArray(entries) || entries.length === 0) return;
				const next =
					(((globalCurrentRef.current + delta) % entries.length) + entries.length) % entries.length;
				globalCurrentRef.current = next;
				setGlobalCurrent(next);
				revealGlobalRow(next);
			};

			// 最近搜索：查询为空时摆在结果区最上面，点一下即填入
			const recentNode =
				recent.length > 0
					? h(
							"div",
							{ className: "ctk-recent", key: "recent" },
							h(
								"div",
								{ className: "ctk-recentHead" },
								h("span", null, t("recent.title")),
								h(
									"button",
									{
										type: "button",
										className: "ctk-recentClear",
										onClick: () => {
											setRecent([]);
											writeRecentQueries([]);
										},
									},
									t("recent.clear"),
								),
							),
							...recent.map((item, index) =>
								h(
									"button",
									{
										type: "button",
										key: "recent-item-" + index,
										className: "ctk-recentItem",
										title: item,
										onClick: () => {
											setQuery(item);
											const element = inputRef.current;
											if (element !== null) {
												element.focus({ preventScroll: true });
												element.select();
											}
										},
									},
									item,
								),
							),
						)
					: null;

			let body;
			if (query.trim() === "") {
				const idle = h(
					"div",
					{ className: "ctk-hint", key: "idle-hint" },
					t(mode === "global" ? "global.hint" : "hint.idle"),
				);
				body = recentNode !== null ? [recentNode, idle] : [idle];
			} else if (compiled.invalid) {
				body = [h("div", { className: "ctk-hint", key: "regex-invalid" }, t("regex.invalid"))];
			} else if (mode === "global") {
				if (scope === "directory") {
					body =
						titleMatches.length === 0
							? [h("div", { className: "ctk-hint", key: "global-title-empty" }, t("global.titleNone"))]
							: titleMatches.map((item, index) => titleRowNode(item, true, undefined, index));
				} else if (titleOnly) {
					const notice = h(
						"div",
						{ className: "ctk-hint ctk-notice", key: "global-disabled" },
						t("global.disabled"),
					);
					if (!showTitle || titleMatches.length === 0) {
						body = [notice];
						if (showTitle) {
							body.push(
								h("div", { className: "ctk-hint", key: "global-title-empty" }, t("global.titleNone")),
							);
						}
					} else {
						body = [notice];
						titleMatches.forEach((item, index) =>
							body.push(titleRowNode(item, false, undefined, index)),
						);
					}
				} else if (globalError !== "") {
					body = [h("div", { className: "ctk-hint", key: "global-error" }, globalError)];
				} else {
					body = globalRows.map((item, index) =>
						h(
							"button",
							{
								type: "button",
								key: "global-" + String(item.sessionId) + "-" + index,
								className: "ctk-row",
								role: "option",
								"aria-selected": index === safeGlobal,
								"data-current": index === safeGlobal ? "true" : "false",
								onClick: () => {
									globalCurrentRef.current = index;
									setGlobalCurrent(index);
									openGlobalResult(item);
								},
							},
							h(
								"span",
								{ className: "ctk-meta" },
								h(
									"span",
									{ className: "ctk-tag tone-session", key: "session" },
									sessionTitleOf(sessionsState, item.sessionId),
								),
							),
							h("span", { className: "ctk-snippet" }, ...markQuery(item.snippet, query, flags)),
						),
					);
					// 标题命中是本地算的，输入后立刻能看到；宿主结果回来后再补在后面
					titleExtras.forEach((item, index) =>
						body.push(titleRowNode(item, true, undefined, globalRows.length + index)),
					);
					if (body.length === 0) {
						body = searching
							? []
							: [h("div", { className: "ctk-hint", key: "global-empty" }, t("global.empty"))];
					}
				}
			} else {
				const contentRows = [];
				if (showContent) {
					let lastTurn = null;
					matches.forEach((match, index) => {
						const turnKey =
							match.turn === null || match.turn === undefined ? null : String(match.turn);
						if (turnKey !== null && turnKey !== lastTurn) {
							lastTurn = turnKey;
							contentRows.push(
								h(
									"div",
									{ className: "ctk-group", key: "group-" + index, role: "presentation" },
									fill(t("turn"), { n: Number(turnKey) }),
								),
							);
						}
						const label = roleLabel(t, match);
						const meta = [
							h("span", { className: "ctk-tag tone-" + label.tone, key: "role" }, label.text),
						];
						if (match.folded) meta.push(h("span", { key: "folded" }, t("folded")));
						if (match.near) meta.push(h("span", { key: "near" }, t("fuzzyTag")));
						contentRows.push(
							h(
								"button",
								{
									type: "button",
									key: "match-" + index,
									className: "ctk-row",
									role: "option",
									"aria-selected": index === current,
									"data-current": index === current ? "true" : "false",
									onClick: () => goTo(index),
								},
								h("span", { className: "ctk-meta" }, meta),
								h(
									"span",
									{ className: "ctk-snippet" },
									...(match.segments ?? []).map((segment, segmentIndex) =>
										segment.hit === true
											? h("mark", { key: "mark-" + segmentIndex }, segment.text)
											: segment.text,
									),
								),
							),
						);
					});
				}
				const titleNodes = showTitle ? titleMatches.map((item) => currentTitleNode(item)) : [];
				body = [...titleNodes, ...contentRows];
				if (body.length === 0) {
					body = [h("div", { className: "ctk-hint", key: "empty" }, t("empty"))];
				}
			}

			const total = matches.length;
			const canStep =
				mode === "session" ? showContent && total > 0 : globalEntries.length > 0;
			let countText = "";
			if (query.trim() !== "" && !compiled.invalid) {
				if (mode === "global") {
					const count = globalEntries.length;
					countText =
						count === 0
							? searching
								? ""
								: t("count.none")
							: safeGlobal +
							  1 +
							  "/" +
							  count +
							  (showContent && !titleOnly && globalMore ? "+" : "");
				} else if (showContent) {
					countText =
						total === 0
							? t("count.none")
							: current + 1 + "/" + total + (total >= FIND_MAX_MATCHES ? "+" : "");
				} else {
					countText = titleMatches.length === 0 ? t("count.none") : String(titleMatches.length);
				}
			}

			// 没搜完（防抖中 / 翻历史中 / 全局请求进行中）：结果底部加一行「搜索中…」
			const searchingRow =
				searching || (mode === "session" && paging)
					? h(
							"div",
							{
								className: "ctk-searching",
								role: "status",
								"aria-live": "polite",
								key: "searching",
							},
							h("span", { className: "ctk-dot", "aria-hidden": "true" }),
							t("searching"),
						)
					: null;
			const listBody = (Array.isArray(body) ? body.slice() : [body]).filter(
				(node) => node !== null && node !== undefined,
			);
			if (searchingRow !== null) listBody.push(searchingRow);

			const style = {
				left: box.left + "px",
				top: box.top + "px",
				width: box.width + "px",
				height: box.height + "px",
			};

			return h(
				"div",
				{
					className: "ctk-panel",
					style,
					role: "search",
					"data-search-switch": "",
					"data-focus-within": "true",
					"aria-label": t("open"),
					onKeyDown: onRootKeyDown,
					onPointerDown: (event) => event.stopPropagation(),
				},
				h(
					"div",
					{ className: "ctk-bar" },
					h("span", { className: "ctk-lead" }, h(primitives.IconSearchOutlineRegular, { size: 15 })),
					h("input", {
						ref: inputRef,
						className: "ctk-input",
						type: "text",
						value: query,
						placeholder: t("placeholder"),
						"aria-label": t("placeholder"),
						spellCheck: false,
						autoComplete: "off",
						autoCorrect: "off",
						autoCapitalize: "off",
						onChange: (event) => setQuery(event.target.value),
						onKeyDown: onInputKeyDown,
					}),
					h("span", { className: "ctk-count", "aria-live": "polite" }, countText),
					h(
						"button",
						{
							type: "button",
							className: "ctk-iconbtn",
							title: t("prev"),
							"aria-label": t("prev"),
							disabled: !canStep,
							onClick: () => step(-1),
						},
						h(primitives.IconChevronUpOutlineRegular, { size: 14 }),
					),
					h(
						"button",
						{
							type: "button",
							className: "ctk-iconbtn",
							title: t("next"),
							"aria-label": t("next"),
							disabled: !canStep,
							onClick: () => step(1),
						},
						h(primitives.IconChevronDownOutlineRegular, { size: 14 }),
					),
					h(
						"button",
						{
							type: "button",
							className: "ctk-mode",
							title: t("mode.switch"),
							"aria-label": t("mode.switch"),
							onClick: () => setMode((value) => (value === "global" ? "session" : "global")),
						},
						mode === "global" ? t("mode.global") : t("mode.session"),
					),
					h(
						"button",
						{
							type: "button",
							className: "ctk-iconbtn",
							title: t("close"),
							"aria-label": t("close"),
							onClick: closePanel,
						},
						h(primitives.IconCloseOutlineRegular, { size: 14 }),
					),
				),
				h(
					"div",
					{ className: "ctk-filters" },
					h(
						"div",
						{ className: "ctk-scope", role: "group", "aria-label": t("scope.label") },
						...["directory", "content", "all"].map((value) =>
							h(
								"button",
								{
									type: "button",
									key: "scope-" + value,
									className: "ctk-seg",
									"data-active": scope === value ? "true" : "false",
									"aria-pressed": scope === value,
									title: t("scope.label") + "：" + t("scope." + value),
									onClick: () => setScope(value),
								},
								t("scope." + value),
							),
						),
					),
					h(
						"div",
						{ className: "ctk-flags", role: "group", "aria-label": t("flag.label") },
						...[
							["caseSensitive", "Aa", "flag.case"],
							["wholeWord", "W", "flag.word"],
							["regex", ".*", "flag.regex"],
						].map(([key, glyph, labelKey]) =>
							h(
								"button",
								{
									type: "button",
									key: "flag-" + key,
									className: "ctk-flag",
									"data-active": flags[key] === true ? "true" : "false",
									"aria-pressed": flags[key] === true,
									title: t(labelKey),
									"aria-label": t(labelKey),
									onClick: () => {
										setFlags((previous) => {
											const next = { ...previous, [key]: !previous[key] };
											writeFindFlags(next);
											return next;
										});
									},
								},
								glyph,
							),
						),
					),
				),
				mode === "session" && showContent
					? h(
							"div",
							{
								className: "ctk-roles",
								role: "group",
								"aria-label": t("role.filter"),
							},
							...ROLE_FILTERS.map(([value, labelKey]) =>
								h(
									"button",
									{
										type: "button",
										key: "role-" + value,
										className: "ctk-role",
										"data-active": roleFilter === value ? "true" : "false",
										"aria-pressed": roleFilter === value,
										title: t(labelKey),
										onClick: () => setRoleFilter(value),
									},
									t(labelKey),
								),
							),
						)
					: null,
				h(
					"div",
					{ className: "ctk-list", role: "listbox", "aria-label": t("results") },
					listBody,
				),
				mode === "session" &&
				showContent &&
				!compiled.invalid &&
				query.trim() !== "" &&
				matches.length === 0 &&
				typeof props.inputActions?.loadOlder === "function"
					? h(
							"div",
							{ className: "ctk-foot" },
							paging
								? null
								: h(
										"button",
										{
											type: "button",
											className: "ctk-more",
											onClick: () => {
												const text = queryRef.current;
												pageHistory(5, () => {
													if (queryRef.current !== text) return true;
													const more = searchCurrent(
														props.sessionId,
														text,
														getSettings().fuzzy,
														flagsRef.current,
														roleRef.current,
													);
													if (more.length === 0) return false;
													applyResults(more, 0);
													revealAndScroll(more[0].anchor);
													return true;
												});
											},
										},
										t("paging.load"),
									),
						)
					: null,
				mode === "global" && globalMore
					? h("div", { className: "ctk-foot" }, h("span", null, t("global.more")))
					: null,
				mode === "global" &&
				showContent &&
				!titleOnly &&
				query.trim() !== "" &&
				!compiled.invalid &&
				(flags.caseSensitive || flags.wholeWord || flags.regex)
					? h(
							"div",
							{ className: "ctk-foot", key: "flags-note" },
							h("span", null, t(flags.regex ? "global.regexNote" : "global.flagsNote")),
						)
					: null,
				total >= FIND_MAX_MATCHES && mode === "session"
					? h(
							"div",
							{ className: "ctk-foot" },
							h("span", null, fill(t("truncated"), { n: FIND_MAX_MATCHES })),
						)
					: null,
				h(
					"div",
					{
						ref: gripRef,
						className: "ctk-sizegrip",
						role: "separator",
						"aria-orientation": "horizontal",
						"aria-label": t("resize"),
						title: t("resize"),
						tabIndex: 0,
						"data-active": resizing ? "true" : "false",
						onPointerDown: drag.onPointerDown,
						onPointerMove: drag.onPointerMove,
						onPointerUp: drag.onPointerUp,
						onPointerCancel: drag.onPointerCancel,
						onLostPointerCapture: drag.onLostPointerCapture,
						onKeyDown: drag.onKeyDown,
					},
				),
			);
		}

		function FindHeaderAction(props) {
			const settings = useSettings();
			const [open, setOpen] = React.useState(false);
			const [request, setRequest] = React.useState(() => ({ seq: 0, mode: "session", query: "" }));
			const requestSeqRef = React.useRef(0);
			const openRef = React.useRef(false);
			const bind = props.t;
			const label = typeof bind === "function" ? bind("open") : FALLBACK.open;
			const enabled = settings.search;
			const sessionId = props.sessionId;
			openRef.current = open;

			const openWith = React.useCallback((mode, query, intent) => {
				const nextMode = mode === "global" ? "global" : "session";
				requestSeqRef.current += 1;
				const nextRequest = {
					seq: requestSeqRef.current,
					mode: nextMode,
					query: typeof query === "string" ? query : "",
				};
				if (intent === "quote") nextRequest.intent = "quote";
				setRequest(nextRequest);
				currentFindMode = nextMode;
				setOpen(true);
			}, []);

			React.useEffect(() => {
				if (!enabled) {
					setOpen(false);
					return undefined;
				}
				if (typeof props.trackPresence === "function") props.trackPresence(true);
				const onOpen = (event) => {
					const detail = event !== null && event !== undefined ? event.detail : null;
					// 从全局结果跳到别的会话：只有目标会话的头部才消费待搜索词
					if (detail !== null && typeof detail === "object" && detail.fromPending === true) {
						if (pendingFindQuery === null) return;
						if (
							detail.sessionId !== undefined &&
							sessionId !== undefined &&
							detail.sessionId !== sessionId
						) {
							return;
						}
						const query = pendingFindQuery;
						pendingFindQuery = null;
						openWith("session", query);
						return;
					}
					const wanted =
						detail !== null && typeof detail === "object" && detail.mode === "global"
							? "global"
							: "session";
					const quoteIntent =
						detail !== null && typeof detail === "object" && detail.intent === "quote";
					if (quoteIntent) detail.handled = true;
					// 已打开时：再按同一个快捷键关闭；换另一个快捷键保留查询与范围，只切模式
					if (openRef.current && !quoteIntent) {
						if (currentFindMode === wanted) {
							rememberRecentQuery(currentFindQuery);
							setOpen(false);
							return;
						}
						openWith(wanted, "");
						return;
					}
					openWith(
						wanted,
						detail !== null && typeof detail === "object" ? detail.query : "",
						quoteIntent ? "quote" : undefined,
					);
				};
				window.addEventListener(FIND_EVENT_OPEN, onOpen);
				return () => {
					if (typeof props.trackPresence === "function") props.trackPresence(false);
					window.removeEventListener(FIND_EVENT_OPEN, onOpen);
				};
			}, [enabled, sessionId, openWith]);

			if (!enabled) return null;

			return h(
				React.Fragment,
				null,
				h(
					"button",
					{
						type: "button",
						className: "ctk-trigger",
						title:
							label +
							(IS_MAC ? " · ⌘F / ⇧⌘F" : " · Ctrl+F / Ctrl+Shift+F"),
						"aria-label": label,
						"aria-haspopup": "dialog",
						"aria-expanded": open,
						"data-active": open ? "true" : "false",
						onClick: () => {
							if (open) setOpen(false);
							else openWith("session", "");
						},
					},
					h(primitives.IconSearchOutlineRegular, { size: 15 }),
				),
				open
					? ReactDOM.createPortal(
							h(FindPanel, {
								bind: typeof bind === "function" ? bind : null,
								inputActions: props.inputActions,
								sessionId,
								request,
								searchSessions:
									sessionSearchService !== null ? sessionSearchService : undefined,
								sessionList: sessionListSource !== null ? sessionListSource : undefined,
								openSession: sessionOpener !== null ? sessionOpener : undefined,
								onClose: () => setOpen(false),
							}),
							document.body,
						)
					: null,
			);
		}

		// ============================================================
		// 功能二：输入框高度
		// ============================================================
		function clampComposerHeight(value) {
			const rounded = Math.round(Number(value));
			if (!Number.isFinite(rounded)) return COMPOSER_MIN_H;
			const viewport = window.innerHeight || 900;
			const max = Math.max(COMPOSER_MIN_H + COMPOSER_STEP, Math.min(COMPOSER_MAX_H, viewport - 120));
			return Math.min(Math.max(rounded, COMPOSER_MIN_H), max);
		}

		function applyPin(value) {
			const root = document.documentElement;
			if (value === null || value === undefined) root.style.removeProperty(PIN_VAR);
			else root.style.setProperty(PIN_VAR, Math.round(value) + "px");
		}

		function seatOf(node) {
			return node && node.closest ? node.closest("[data-composer-seat]") : null;
		}

		function scrollOf(seat) {
			if (!seat) return null;
			return seat.querySelector("[data-input-scroll]") || seat.querySelector('[class*="_scroll"]');
		}

		function measureComposer(node) {
			const scroll = scrollOf(seatOf(node));
			return scroll ? Math.round(scroll.getBoundingClientRect().height) : COMPOSER_DEFAULT_H;
		}

		function baseComposerHeight(node) {
			const collapsed = readNumber(COMPOSER_COLLAPSED_KEY);
			if (collapsed !== null) return collapsed;
			const pinned = readNumber(COMPOSER_HEIGHT_KEY);
			return pinned === null ? measureComposer(node) : clampComposerHeight(pinned);
		}

		/** 折叠后 = 三行文字的高度（含上下内边距）。 */
		function collapsedComposerHeight(node) {
			const scroll = scrollOf(seatOf(node));
			if (scroll === null) return COMPOSER_MIN_H;
			const style = window.getComputedStyle(scroll);
			const lineHeight = Number.parseFloat(style.lineHeight);
			const padding =
				(Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
			const line = Number.isFinite(lineHeight) && lineHeight > 0 ? lineHeight : 24;
			return Math.max(COMPOSER_MIN_H, Math.round(line * 3 + padding));
		}

		function clearComposerCollapsed() {
			try {
				window.localStorage.removeItem(COMPOSER_COLLAPSED_KEY);
				window.localStorage.removeItem(COMPOSER_EXPAND_KEY);
			} catch (error) {
				/* 忽略 */
			}
		}

		/**
		 * 双击输入框：折叠到两行 ↔ 还原到折叠前的状态。
		 * 折叠前如果是钉住的高度就还原那个高度；原来是自动增高就还原自动。
		 * @param node - 输入框内的任意节点（用来量行高）。
		 * @returns "collapsed" | "expanded"
		 */
		function toggleComposerCollapse(node) {
			try {
				const collapsed = readNumber(COMPOSER_COLLAPSED_KEY);
				if (collapsed !== null) {
					const remembered = window.localStorage.getItem(COMPOSER_EXPAND_KEY);
					clearComposerCollapsed();
					if (remembered === null || remembered === "auto") {
						applyPin(null);
						window.localStorage.removeItem(COMPOSER_HEIGHT_KEY);
					} else {
						const value = clampComposerHeight(Number(remembered));
						applyPin(value);
						writeNumber(COMPOSER_HEIGHT_KEY, value);
					}
					return "expanded";
				}
				const pinned = readNumber(COMPOSER_HEIGHT_KEY);
				window.localStorage.setItem(
					COMPOSER_EXPAND_KEY,
					pinned === null ? "auto" : String(clampComposerHeight(pinned)),
				);
				const height = collapsedComposerHeight(node);
				window.localStorage.setItem(COMPOSER_COLLAPSED_KEY, String(height));
				applyPin(height);
				return "collapsed";
			} catch (error) {
				return "expanded";
			}
		}

		/** 挂载 / 窗口缩放后按存储恢复高度：折叠态优先。 */
		function restoreComposerPin(node) {
			const collapsed = readNumber(COMPOSER_COLLAPSED_KEY);
			if (collapsed !== null) {
				applyPin(collapsed);
				return;
			}
			const saved = readNumber(COMPOSER_HEIGHT_KEY);
			if (saved !== null) applyPin(clampComposerHeight(saved));
		}

		function ComposerGrip(props) {
			const settings = useSettings();
			const enabled = settings.composerHeight;
			const t = React.useMemo(() => translator(props.bind), [props.bind]);
			const ref = React.useRef(null);
			const [active, setActive] = React.useState(false);

			// 打开/还原：只在启用时接管高度
			React.useEffect(() => {
				if (!enabled) {
					applyPin(null);
					return undefined;
				}
				restoreComposerPin(ref.current);
				return () => applyPin(null);
			}, [enabled]);

			React.useEffect(() => {
				if (!enabled) return undefined;
				const onResize = () => restoreComposerPin(ref.current);
				window.addEventListener("resize", onResize);
				return () => window.removeEventListener("resize", onResize);
			}, [enabled]);

			// 双击输入框任意空白/文字 → 折叠到两行；再双击还原
			// （监听挂在 document 上，所有输入框共用一套逻辑，见 apply 里的注册）

			React.useEffect(() => {
				return () => document.documentElement.classList.remove(DRAG_ROOT_CLASS);
			}, []);

			const commit = (value) => {
				const next = clampComposerHeight(value);
				clearComposerCollapsed();
				applyPin(next);
				writeNumber(COMPOSER_HEIGHT_KEY, next);
				return next;
			};

			const reset = () => {
				applyPin(null);
				clearComposerCollapsed();
				try {
					window.localStorage.removeItem(COMPOSER_HEIGHT_KEY);
				} catch (error) {
					/* 忽略 */
				}
			};

			// 拖动下限 = 两行的高度（和双击折叠后的高度一致），往下拖能拖到底
			const dragFloorRef = React.useRef(COMPOSER_MIN_H);

			const readStart = () => {
				const collapsed = readNumber(COMPOSER_COLLAPSED_KEY);
				dragFloorRef.current =
					collapsed !== null ? collapsed : collapsedComposerHeight(ref.current);
				return baseComposerHeight(ref.current);
			};

			const dragClamp = (value) => {
				const viewport = window.innerHeight || 900;
				const max = Math.max(COMPOSER_MIN_H + COMPOSER_STEP, Math.min(COMPOSER_MAX_H, viewport - 120));
				const rounded = Math.round(Number(value));
				if (!Number.isFinite(rounded)) return dragFloorRef.current;
				return Math.min(Math.max(rounded, dragFloorRef.current), max);
			};

			const dragCommit = (value) => {
				// 还停在折叠高度（几乎没动）→ 保持折叠，不要松手忽然变形
				if (readNumber(COMPOSER_COLLAPSED_KEY) !== null && value <= dragFloorRef.current + 1) {
					applyPin(dragFloorRef.current);
					return dragFloorRef.current;
				}
				return commit(value);
			};

			const drag = useVerticalDrag({
				ref,
				direction: -1,
				step: COMPOSER_STEP,
				readStart,
				clamp: dragClamp,
				onPreview: (value) => applyPin(value),
				onCommit: dragCommit,
				onReset: reset,
				onToggle: () => toggleComposerCollapse(ref.current),
				onActiveChange: setActive,
			});

			if (!enabled) return null;

			return h("div", {
				ref,
				className: GRIP_CLASS,
				role: "separator",
				"aria-orientation": "horizontal",
				"aria-label": t("grip.label"),
				title: t("grip.title"),
				tabIndex: 0,
				"data-active": active ? "true" : undefined,
				onPointerDown: drag.onPointerDown,
				onPointerMove: drag.onPointerMove,
				onPointerUp: drag.onPointerUp,
				onPointerCancel: drag.onPointerCancel,
				onLostPointerCapture: drag.onLostPointerCapture,
				onKeyDown: drag.onKeyDown,
			});
		}

		// ============================================================
		// 功能四：@ 候选的模糊匹配
		//
		// 宿主的文件候选本来就走子序列打分（scoreCandidate），但 `@` 里的
		// **会话候选**只做逐字段 includes（listCandidates），所以乱序、多词、
		// 轻微拼错都搜不到。这里包一层宿主的 `@` 源（trigger "@"、name
		// "reference"）的 candidates：开关打开时，额外用空查询把整份会话池拿
		// 回来，自己做子序列 + 多词打分再合并；关掉就原样返回宿主结果。
		// ============================================================
		const FUZZY_MAX_EXTRAS = 50;

		/** 子序列 + 子串打分；returns 0 when the needle is absent. */
		function fuzzyScore(text, needles) {
			const haystack = String(text).toLowerCase();
			if (haystack === "") return 0;
			if (needles.length === 0) return 1;
			let total = 0;
			for (const needle of needles) {
				const at = haystack.indexOf(needle);
				let score;
				if (at === 0) score = 900;
				else if (at > 0) score = 700 - Math.min(at, 200);
				else {
					let cursor = 0;
					let gap = 0;
					for (const character of needle) {
						const found = haystack.indexOf(character, cursor);
						if (found < 0) return 0;
						gap += found - cursor;
						cursor = found + 1;
					}
					score = 320 - Math.min(gap, 200);
				}
				total += score;
			}
			return total;
		}

		function rowScore(row, needles) {
			const nameScore = fuzzyScore(row.name ?? "", needles);
			if (nameScore > 0) return nameScore;
			const descriptionScore = fuzzyScore(row.description ?? "", needles);
			return descriptionScore === 0 ? 0 : descriptionScore / 4;
		}

		function isSessionRow(row) {
			return row !== null && typeof row === "object" && row.icon === "session";
		}

		/**
		 * 合并宿主结果：文件行原样保留，会话行 = 宿主命中 + 模糊补上的。
		 * @param original - 宿主 `@` 源的 candidates。
		 * @param session - 会话投影。
		 * @param request - 宿主候选请求（query/quoted/drilled/position/signal）。
		 */
		async function mergedCandidates(original, session, request) {
			const trimmed = String(request.query ?? "").trim();
			if (!getSettings().fuzzy || trimmed === "") return original(session, request);
			const needles = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
			let exact;
			let pool;
			try {
				[exact, pool] = await Promise.all([
					original(session, request),
					original(session, { ...request, query: "" }),
				]);
			} catch (error) {
				const fallback = await original(session, request).catch(() => []);
				return Array.isArray(fallback) ? fallback : [];
			}
			if (request.signal !== undefined && request.signal.aborted === true) return exact;
			const exactRows = Array.isArray(exact) ? exact : [];
			const poolRows = Array.isArray(pool) ? pool : [];
			const exactSessions = exactRows.filter(isSessionRow);
			const exactValues = new Set(exactSessions.map((row) => row.value));
			const extras = [];
			for (const row of poolRows) {
				if (!isSessionRow(row)) continue;
				if (exactValues.has(row.value)) continue;
				const score = rowScore(row, needles);
				if (score > 0) extras.push({ row, score });
			}
			if (extras.length === 0) return exact;
			extras.sort((left, right) => right.score - left.score);
			const added = extras.slice(0, FUZZY_MAX_EXTRAS).map((entry) => ({
				...entry.row,
				// 让用户看得出这一条是插件补的模糊命中
				description:
					typeof entry.row.description === "string" && entry.row.description !== ""
						? translate("fuzzyTag") + " · " + entry.row.description
						: translate("fuzzyTag"),
			}));

			// 按 section 归组，保持「子智能体 → 会话」的原始顺序。
			const order = [];
			const grouped = new Map();
			const push = (row) => {
				const key = typeof row.section === "string" ? row.section : "";
				if (!grouped.has(key)) {
					grouped.set(key, []);
					order.push(key);
				}
				grouped.get(key).push(row);
			};
			for (const row of exactSessions) push(row);
			for (const row of added) push(row);
			for (const row of poolRows) {
				if (!isSessionRow(row)) continue;
				const key = typeof row.section === "string" ? row.section : "";
				if (!order.includes(key)) {
					grouped.set(key, []);
					order.push(key);
				}
			}
			const mergedSessions = [];
			for (const key of order) mergedSessions.push(...(grouped.get(key) ?? []));

			return [...exactRows.filter((row) => !isSessionRow(row)), ...mergedSessions];
		}

		/** 包住宿主的 `@` 源；已经包过就跳过（重复注册/热重载安全）。 */
		function wrapReferenceSource(source) {
			if (source === null || typeof source !== "object") return null;
			if (typeof source.candidates !== "function") return null;
			if (source.candidates.__ctkFuzzy === true) return null;
			const original = source.candidates;
			const wrapped = function candidates(session, request) {
				return mergedCandidates(original.bind(source), session, request);
			};
			wrapped.__ctkFuzzy = true;
			source.candidates = wrapped;
			return () => {
				if (source.candidates === wrapped) source.candidates = original;
			};
		}

		// ============================================================
		// 设置分区
		// ============================================================

		/**
		 * 「已添加的开关」里的一行：读/写来源插件 Config 的布尔字段（走 configForms）。
		 * @param props - { t, ns, field, label, volatile }。
		 */
		function PinnedSwitchRow(props) {
			const { t, ns, field, label, volatile } = props;
			const form = React.useMemo(() => {
				if (configFormsApi === null || configFormsApi === undefined) return null;
				try {
					if (typeof configFormsApi.get !== "function") return null;
					const value = configFormsApi.get(ns);
					return value === undefined || value === null ? null : value;
				} catch (error) {
					return null;
				}
			}, [ns]);
			const subscribe = React.useCallback(
				(listener) => {
					if (form === null || typeof form.subscribe !== "function") return () => {};
					return form.subscribe(listener);
				},
				[form],
			);
			const readSnapshot = React.useCallback(
				() => (form === null || typeof form.getSnapshot !== "function" ? null : form.getSnapshot()),
				[form],
			);
			const snapshot = React.useSyncExternalStore(subscribe, readSnapshot, readSnapshot);
			const value =
				snapshot !== null && snapshot !== undefined && snapshot.value !== null && snapshot.value !== undefined
					? snapshot.value[field]
					: undefined;
			const ready = snapshot !== null && snapshot !== undefined && snapshot.status === "ready";
			let hint = fill(t("pins.source"), { ns: shortNamespace(ns) });
			if (volatile === false) hint += " · " + t("pins.needReload");
			if (!ready) hint += " · " + t("pins.unavailable");
			return h(
				"div",
				{ className: "ctk-pin" },
				h(
					"div",
					{ className: "ctk-itemText" },
					h("div", { className: "ctk-itemLabel" }, label),
					h("div", { className: "ctk-itemHint" }, hint),
				),
				h(primitives.Switch, {
					checked: value === true,
					label,
					onChange: (checked) => {
						if (form === null || typeof form.set !== "function") return;
						try {
							const pending = form.set(field, checked === true);
							if (pending !== undefined && pending !== null && typeof pending.catch === "function") {
								pending.catch(() => {});
							}
						} catch (error) {
							/* 宿主拒绝时快照会回滚 */
						}
					},
				}),
				h(
					"button",
					{
						type: "button",
						className: "ctk-pinRemove",
						title: t("pins.remove"),
						"aria-label": t("pins.remove"),
						onClick: () => unpinSwitch(ns, field),
					},
					"×",
				),
			);
		}

		function ToolkitSection(props) {
			const t = React.useMemo(() => translator(props.t), [props.t]);
			const settings = useSettings();
			const pinned = React.useSyncExternalStore(
				subscribePinnedSwitches,
				getPinnedSwitches,
				getPinnedSwitches,
			);
			const [catalog, setCatalog] = React.useState(() => collectSwitchCandidates());
			const [pickerOpen, setPickerOpen] = React.useState(false);
			const [query, setQuery] = React.useState("");
			const [collapsed, setCollapsed] = React.useState(() => readPinsCollapsed());

			// 候选清单来自宿主 configForms.describe()；宿主刷新时跟着刷新
			React.useEffect(() => {
				const refresh = () => setCatalog(collectSwitchCandidates());
				refresh();
				if (configFormsApi === null || configFormsApi === undefined) return undefined;
				let face = null;
				try {
					if (typeof configFormsApi.describe === "function") face = configFormsApi.describe();
				} catch (error) {
					face = null;
				}
				if (face === null || face === undefined) return undefined;
				try {
					if (typeof face.ensure === "function") {
						const pending = face.ensure();
						if (pending !== undefined && pending !== null && typeof pending.catch === "function") {
							pending.catch(() => {});
						}
					}
				} catch (error) {
					/* 忽略 */
				}
				const off = typeof face.subscribe === "function" ? face.subscribe(refresh) : undefined;
				return () => {
					if (typeof off === "function") off();
				};
			}, []);

			const trimmed = query.trim();
			const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
			const scored = [];
			for (const entry of catalog) {
				const labelScore = fuzzyScore(entry.label, tokens);
				const keyScore = fuzzyScore(entry.key, tokens) / 3;
				const nsScore = fuzzyScore(entry.ns, tokens) / 4;
				const score = tokens.length === 0 ? 1 : Math.max(labelScore, keyScore, nsScore);
				if (score > 0) scored.push({ entry, score });
			}
			scored.sort(
				(a, b) =>
					b.score - a.score ||
					a.entry.label.localeCompare(b.entry.label) ||
					a.entry.ns.localeCompare(b.entry.ns) ||
					a.entry.key.localeCompare(b.entry.key),
			);
			const matches = scored.map((item) => item.entry);
			const pinnedKeys = new Set(pinned.map((entry) => entry.ns + "\u0000" + entry.key));
			const catalogByKey = new Map(catalog.map((entry) => [entry.ns + "\u0000" + entry.key, entry]));

			const pickRow = (entry) => {
				const isPinned = pinnedKeys.has(entry.ns + "\u0000" + entry.key);
				const tag = isPinned ? t("pins.added") : entry.volatile === false ? t("pins.needReload") : "";
				return h(
					"button",
					{
						type: "button",
						className: "ctk-pick",
						key: entry.ns + "\u0000" + entry.key,
						disabled: isPinned,
						title: shortNamespace(entry.ns) + "." + entry.key,
						onClick: () => pinSwitch(entry.ns, entry.key),
					},
					h("span", { className: "ctk-pickPlus", "aria-hidden": "true" }, isPinned ? "✓" : "+"),
					h(
						"span",
						{ className: "ctk-pickText" },
						h("span", { className: "ctk-pickLabel" }, entry.label),
						h("span", { className: "ctk-pickSrc" }, shortNamespace(entry.ns) + "." + entry.key),
					),
					tag !== "" ? h("span", { className: "ctk-pickTag" }, tag) : null,
				);
			};

			const item = (key, label, hint) =>
				h(
					"div",
					{ className: "ctk-item", key },
					h(
						"div",
						{ className: "ctk-itemText" },
						h("div", { className: "ctk-itemLabel" }, label),
						h("div", { className: "ctk-itemHint" }, hint),
					),
					h(primitives.Switch, {
						checked: settings[key] === true,
						label,
						onChange: (checked) => setSetting(key, checked === true),
					}),
				);

			let pickerBody = null;
			if (!collapsed) {
				const children = [];
				if (matches.length > 0) {
					for (const entry of matches) children.push(pickRow(entry));
				} else {
					children.push(h("div", { className: "ctk-pickEmpty", key: "empty" }, t("pins.empty")));
				}
				pickerBody = h("div", { className: "ctk-pickerBody" }, children);
			}

			const picker = pickerOpen
				? h(
						"div",
						{ className: "ctk-picker" },
						h("input", {
							className: "ctk-pickerInput",
							type: "text",
							value: query,
							"aria-label": t("pins.add"),
							autoFocus: true,
							onChange: (event) => {
								setQuery(event.target.value);
							},
							onKeyDown: (event) => {
								if (event.key === "Escape") {
									event.stopPropagation();
									setPickerOpen(false);
								}
							},
						}),
						h(
							"button",
							{
								type: "button",
								className: "ctk-pickerToggle",
								"aria-expanded": collapsed ? "false" : "true",
								onClick: () => {
									const next = !collapsed;
									setCollapsed(next);
									writePinsCollapsed(next);
								},
							},
							h("span", { className: "ctk-chevron", "aria-hidden": "true" }, collapsed ? "▸" : "▾"),
							h("span", null, t("pins.existing")),
							h(
								"span",
								{ className: "ctk-pickerCount" },
								fill(t("pins.count"), { matched: String(matches.length), total: String(catalog.length) }),
							),
						),
						pickerBody,
					)
				: null;

			const pinnedBlock =
				pinned.length === 0
					? null
					: h(
							"div",
							{ className: "ctk-pins" },
							h("div", { className: "ctk-pinsTitle" }, t("pins.addedTitle")),
							pinned.map((entry) => {
								const known = catalogByKey.get(entry.ns + "\u0000" + entry.key);
								return h(PinnedSwitchRow, {
									key: entry.ns + "\u0000" + entry.key,
									t,
									ns: entry.ns,
									field: entry.key,
									label: known !== undefined ? known.label : shortNamespace(entry.ns) + "." + entry.key,
									volatile: known !== undefined ? known.volatile : undefined,
								});
							}),
						);

			return h(
				"div",
				{ className: "ctk-settings" },
				h(
					"div",
					{ className: "ctk-headRow" },
					h(
						"div",
						{ className: "ctk-head" },
						h("div", { className: "ctk-title" }, t("settings.nav")),
						h("div", { className: "ctk-desc" }, t("settings.description")),
					),
					h(
						"button",
						{
							type: "button",
							className: "ctk-add",
							title: t("pins.add"),
							"aria-label": t("pins.add"),
							"aria-expanded": pickerOpen ? "true" : "false",
							onClick: () => setPickerOpen((open) => !open),
						},
						"+",
					),
				),
				picker,
				h(
					"div",
					{ className: "ctk-items" },
					item("search", t("settings.search"), t("settings.searchHint")),
					item("fuzzy", t("settings.fuzzy"), t("settings.fuzzyHint")),
					item("composerHeight", t("settings.composerHeight"), t("settings.composerHeightHint")),
					item("actionsLeft", t("settings.actionsLeft"), t("settings.actionsLeftHint")),
				),
				h(
					"div",
					{ className: "ctk-actions" },
					h(
						"button",
						{
							type: "button",
							className: "ctk-reset",
							title: t("settings.resetHint"),
							onClick: () => resetSettings(),
						},
						t("settings.reset"),
					),
				),
				pinnedBlock,
			);
		}

		// ============================================================
		// 样式
		// ============================================================
		const FIND_CSS = [
			".ctk-trigger{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#9aa0a6);cursor:pointer;flex:none;transition:background .12s,color .12s}",
			".ctk-trigger:hover{background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.08));color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-trigger:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:1px}",
			'.ctk-trigger[data-active="true"]{background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.08));color:var(--dsw-alias-label-primary,#e8eaed)}',
			".ctk-panel{position:fixed;display:flex;flex-direction:column;box-sizing:border-box;width:clamp(280px,400px,calc(100vw - 96px));background:var(--dsw-alias-bg-layer-1,#1e1e1f);border:1px solid var(--dsw-elevation-stroke-color,rgba(255,255,255,.12));border-radius:var(--dsw-radius-lg,14px);box-shadow:var(--dsw-elevation-panel,0 16px 40px rgba(0,0,0,.36));color:var(--dsw-alias-label-primary,#e8eaed);font-size:13px;font-family:inherit;overflow:hidden;z-index:60;contain:layout paint}",
			".ctk-panel *{box-sizing:border-box}",
			".ctk-bar{display:flex;align-items:center;gap:4px;padding:7px 7px 7px 10px;border-bottom:1px solid var(--dsw-elevation-stroke-color,rgba(255,255,255,.1));flex:none}",
			".ctk-lead{display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-tertiary,#8b8f95);flex:none}",
			".ctk-input{flex:1 1 auto;min-width:0;height:24px;padding:0 4px;border:0;background:transparent;color:inherit;font:inherit;font-size:13px;line-height:24px;outline:none}",
			".ctk-input::placeholder{color:var(--dsw-alias-label-tertiary,#8b8f95)}",
			".ctk-filters{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-bottom:1px solid var(--dsw-elevation-stroke-color,rgba(255,255,255,.08));flex:none;flex-wrap:wrap}",
			".ctk-scope,.ctk-flags{display:flex;align-items:center;gap:1px;flex:none}",
			".ctk-roles{display:flex;align-items:center;gap:2px;padding:4px 8px;border-bottom:1px solid var(--dsw-elevation-stroke-color,rgba(255,255,255,.08));flex:none;overflow-x:auto;scrollbar-width:none}",
			".ctk-roles::-webkit-scrollbar{display:none}",
			".ctk-role{flex:none;display:inline-flex;align-items:center;height:20px;padding:0 7px;border:0;border-radius:999px;background:transparent;color:var(--dsw-alias-label-tertiary,#8b8f95);font:inherit;font-size:11px;line-height:16px;cursor:pointer;white-space:nowrap}",
			".ctk-role:hover{color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-role[data-active='true']{background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.1));color:var(--dsw-alias-label-primary,#fff)}",
			".ctk-role:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:0}",
			".ctk-scope{background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.05));border-radius:8px;padding:1px}",
			".ctk-seg{flex:none;display:inline-flex;align-items:center;height:22px;padding:0 8px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-tertiary,#8b8f95);font:inherit;font-size:11px;line-height:16px;cursor:pointer;white-space:nowrap}",
			".ctk-seg:hover{color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-seg[data-active='true']{background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.12));color:var(--dsw-alias-label-primary,#fff)}",
			".ctk-seg:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:0}",
			".ctk-flag{flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;padding:0 5px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary,#8b8f95);font:inherit;font-size:11px;line-height:16px;font-weight:600;cursor:pointer}",
			".ctk-flag:hover{color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-flag[data-active='true']{border-color:var(--dsw-alias-state-business-primary,#4c8dff);background:rgba(76,141,255,.16);color:var(--dsw-alias-label-primary,#fff)}",
			".ctk-flag:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:0}",
			".ctk-recent{display:flex;flex-direction:column;gap:1px;padding:4px 4px 6px;margin-bottom:2px;border-bottom:1px dashed var(--dsw-elevation-stroke-color,rgba(255,255,255,.1))}",
			".ctk-recentHead{display:flex;align-items:center;justify-content:space-between;padding:0 4px 2px;font-size:10px;line-height:14px;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,#8b8f95)}",
			".ctk-recentClear{border:0;background:transparent;padding:0;font:inherit;font-size:10px;line-height:14px;color:var(--dsw-alias-label-tertiary,#8b8f95);cursor:pointer}",
			".ctk-recentClear:hover{color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-recentItem{display:block;width:100%;padding:4px 6px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#b6bac0);font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".ctk-recentItem:hover{background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06));color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-count{flex:none;min-width:44px;text-align:right;padding:0 2px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,#8b8f95);font-variant-numeric:tabular-nums;white-space:nowrap}",
			".ctk-iconbtn{flex:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#9aa0a6);cursor:pointer}",
			".ctk-iconbtn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.08));color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-iconbtn:disabled{opacity:.38;cursor:default}",
			".ctk-iconbtn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:0}",
			".ctk-list{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:4px}",
			".ctk-hint{padding:12px 10px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#8b8f95)}",
			".ctk-notice{padding:8px 10px;margin:2px 2px 6px;border-radius:8px;border:1px solid rgba(255,196,0,.28);background:rgba(255,196,0,.10);color:var(--dsw-alias-label-secondary,#b6bac0)}",
			".ctk-row{display:flex;flex-direction:column;gap:2px;width:100%;padding:6px 8px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}",
			".ctk-row:hover{background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06))}",
			'.ctk-row[data-current="true"]{background:rgba(120,150,255,.16);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4c8dff) 20%,transparent)}',
			".ctk-group{padding:6px 8px 2px;font-size:10px;line-height:14px;letter-spacing:.04em;color:var(--dsw-alias-label-tertiary,#8b8f95)}",
			".ctk-meta{display:flex;align-items:center;gap:6px;font-size:10px;line-height:14px;letter-spacing:.02em;color:var(--dsw-alias-label-tertiary,#8b8f95);text-transform:none}",
			".ctk-tag{flex:none}",
			".ctk-tag.tone-session{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary,#b6bac0)}",
			".ctk-mode{flex:none;display:inline-flex;align-items:center;height:22px;padding:0 7px;border:1px solid var(--dsw-elevation-stroke-color,rgba(255,255,255,.12));border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,#b6bac0);font:inherit;font-size:11px;line-height:20px;cursor:pointer;white-space:nowrap}",
			".ctk-mode:hover{background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.08));color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-mode:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:1px}",
			".ctk-tag.tone-user{color:var(--dsw-alias-state-business-primary,#4c8dff)}",
			".ctk-snippet{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#b6bac0);overflow-wrap:anywhere;white-space:pre-wrap}",
			".ctk-snippet mark{padding:0 1px;border-radius:3px;background:rgba(255,196,0,.34);color:inherit}",
			".ctk-foot{flex:none;display:flex;align-items:center;justify-content:flex-start;padding:2px 10px 4px;font-size:10px;color:var(--dsw-alias-label-tertiary,#8b8f95)}",
			".ctk-more{border:0;background:transparent;padding:2px 0;font:inherit;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary,#b6bac0);cursor:pointer;text-decoration:underline;text-underline-offset:2px}",
			".ctk-more:hover{color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-more:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:2px;border-radius:4px}",
			".ctk-searching{display:flex;align-items:center;gap:6px;padding:7px 8px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,#8b8f95)}",
			".ctk-dot{flex:none;width:8px;height:8px;border-radius:50%;border:1.5px solid currentColor;border-right-color:transparent;animation:ctk-spin .7s linear infinite}",
			"@keyframes ctk-spin{to{transform:rotate(360deg)}}",
			".ctk-sizegrip{flex:none;display:flex;align-items:center;justify-content:center;height:12px;cursor:ns-resize;touch-action:none;user-select:none;-webkit-user-select:none;background:transparent}",
			'.ctk-sizegrip::before{content:"";width:44px;height:3px;border-radius:999px;background:var(--dsw-alias-label-tertiary,#8b8f95);opacity:.28;transition:opacity .12s}',
			'.ctk-sizegrip:hover::before,.ctk-sizegrip[data-active="true"]::before,.ctk-sizegrip:focus-visible::before{opacity:.85}',
			".ctk-sizegrip:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:-2px;border-radius:6px}",
			"::highlight(" + HIGHLIGHT_ALL + "){background-color:rgba(255,196,0,.42);color:#17150f}",
			"::highlight(" + HIGHLIGHT_CURRENT + "){background-color:#ffab1a;color:#1a1200}",
			"@media (prefers-reduced-motion:no-preference){.ctk-panel{animation:ctk-in .12s ease-out}}",
			"@keyframes ctk-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}",
		].join("\n");

		const HEIGHT_CSS = [
			"[data-composer-seat]:not(:has([class*=\"_composerHero\"])) [data-input-scroll],",
			'[data-composer-seat]:not(:has([class*="_composerHero"])) [class*="_scroll"]{',
			"\tmax-height:var(" + PIN_VAR + ", var(--dsh-composer-text-max-height));",
			"\tmin-height:var(" + PIN_VAR + ", 0px);",
			"}",
			"." + GRIP_CLASS + "{position:absolute;top:0;left:0;right:0;height:12px;display:flex;align-items:flex-start;justify-content:center;cursor:ns-resize;touch-action:none;user-select:none;-webkit-user-select:none;z-index:7;background:transparent;outline:none}",
			"." + GRIP_CLASS + '::before{content:"";width:48px;height:4px;margin-top:3px;border-radius:999px;background:var(--dsw-alias-label-tertiary);opacity:.22;transition:opacity .12s}',
			"." + GRIP_CLASS + ':hover::before,.' + GRIP_CLASS + '[data-active="true"]::before,.' + GRIP_CLASS + ":focus-visible::before{opacity:.9}",
			"." + GRIP_CLASS + ":focus-visible{box-shadow:inset 0 0 0 1px var(--dsw-alias-state-business-primary);border-radius:var(--dsw-radius-sm)}",
			"html." + DRAG_ROOT_CLASS + "{cursor:ns-resize!important}",
			"html." + DRAG_ROOT_CLASS + ",html." + DRAG_ROOT_CLASS + " *{user-select:none!important;-webkit-user-select:none!important}",
		].join("\n");

		const ACTIONS_CSS = [
			/* 审批卡：按钮行原本 justify-content:flex-end */
			'[data-approval-key] [class*="actionRow"],',
			"[data-approval-key] > div > :last-child {",
			"\tjustify-content: flex-start !important;",
			"}",
			"",
			/* 提问卡：footer 是 space-between（页码、反馈、按钮组），整行反向即可把按钮组换到最左 */
			'[data-question-key] footer:has([class*="footerActions"]) {',
			"\tflex-direction: row-reverse !important;",
			"}",
			"",
			/* 计划确认卡：footer 是 space-between（反馈、按钮组） */
			'[data-plan-review-key] [class*="footer"] {',
			"\tflex-direction: row-reverse !important;",
			"}",
		].join("\n");

		const ROW_CSS = [
			".ctk-settings{display:flex;flex-direction:column;gap:14px;padding:20px 0 24px;max-width:760px}",
			".ctk-head{display:flex;flex-direction:column;gap:4px;min-width:0}",
			".ctk-title{color:var(--dsw-alias-label-primary,#e8eaed);font-size:16px;font-weight:500;line-height:24px}",
			".ctk-desc{color:var(--dsw-alias-label-tertiary,#8b8f95);font-size:12px;line-height:18px}",
			".ctk-items{display:flex;flex-direction:column;gap:2px}",
			".ctk-item{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:8px 0;min-width:0}",
			".ctk-itemText{display:flex;flex-direction:column;gap:2px;min-width:0}",
			".ctk-itemLabel{color:var(--dsw-alias-label-primary,#e8eaed);font-size:13px;line-height:20px}",
			".ctk-itemHint{color:var(--dsw-alias-label-tertiary,#8b8f95);font-size:11px;line-height:16px}",
			".ctk-actions{display:flex;justify-content:flex-start;padding-top:2px}",
			".ctk-reset{border:0;background:transparent;padding:2px 0;font:inherit;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#8b8f95);cursor:pointer;text-decoration:underline;text-underline-offset:2px}",
			".ctk-reset:hover{color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-reset:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:2px;border-radius:4px}",
			".ctk-headRow{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}",
			".ctk-add{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:1px solid var(--dsw-elevation-stroke-color,rgba(255,255,255,.14));border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#b6bac0);font:inherit;font-size:18px;line-height:1;cursor:pointer}",
			".ctk-add:hover{background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.08));color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-add:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:1px}",
			".ctk-picker{display:flex;flex-direction:column;gap:2px;padding:10px 10px 8px;border:1px solid var(--dsw-elevation-stroke-color,rgba(255,255,255,.14));border-radius:10px;background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.04))}",
			".ctk-picker *{box-sizing:border-box}",
			".ctk-pickerInput{width:100%;height:32px;padding:0 10px;border:1px solid var(--dsw-elevation-stroke-color,rgba(255,255,255,.14));border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#e8eaed);font:inherit;font-size:13px;line-height:30px;outline:none}",
			".ctk-pickerInput:focus{border-color:var(--dsw-alias-state-business-primary,#4c8dff)}",
			".ctk-pickerToggle{display:flex;align-items:center;gap:6px;width:100%;padding:6px 2px;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#b6bac0);font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer}",
			".ctk-chevron{flex:none;width:12px;color:var(--dsw-alias-label-tertiary,#8b8f95);font-size:10px}",
			".ctk-pickerCount{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-tertiary,#8b8f95);font-variant-numeric:tabular-nums;white-space:nowrap}",
			".ctk-pickerBody{display:flex;flex-direction:column;gap:2px;max-height:260px;overflow:auto;overscroll-behavior:contain}",
			".ctk-pick{display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}",
			".ctk-pick:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.08))}",
			".ctk-pick:disabled{cursor:default;opacity:.62}",
			".ctk-pickPlus{flex:none;width:14px;color:var(--dsw-alias-label-tertiary,#8b8f95);font-size:14px;text-align:center}",
			".ctk-pickText{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 auto}",
			".ctk-pickLabel{font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary,#e8eaed);overflow-wrap:anywhere}",
			".ctk-pickSrc{font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary,#8b8f95);overflow-wrap:anywhere}",
			".ctk-pickTag{flex:none;font-size:10px;color:var(--dsw-alias-label-tertiary,#8b8f95);white-space:nowrap}",
			".ctk-pickEmpty{padding:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#8b8f95)}",
			".ctk-pins{display:flex;flex-direction:column;gap:2px;padding-top:4px;border-top:.5px solid var(--dsw-elevation-stroke-color,rgba(255,255,255,.1))}",
			".ctk-pinsTitle{padding:2px 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#b6bac0)}",
			".ctk-pin{display:flex;align-items:center;gap:12px;padding:8px 0;min-width:0}",
			".ctk-pin .ctk-itemText{flex:1 1 auto}",
			".ctk-pinRemove{flex:none;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary,#8b8f95);font:inherit;font-size:14px;line-height:1;cursor:pointer}",
			".ctk-pinRemove:hover{background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.08));color:var(--dsw-alias-label-primary,#e8eaed)}",
			".ctk-pinRemove:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4c8dff);outline-offset:1px}",
		].join("\n");

		// ============================================================
		// 插件入口
		// ============================================================
		function apply(ctx) {
			let mounted = 0;

			// @ 候选的标记文案在 React 之外也要用
			const locale = ctx.locale;
			translate = translator(
				locale !== undefined && locale !== null && typeof locale.bind === "function" ? locale.bind(NS) : null,
			);

			// 宿主的插件配置可用时以它为准（跨浏览器一致），否则退回 localStorage
			ctx.inject(["configForms"], (scope) => {
				scope.effect(() => {
					connectHostSettings(scope);
				}, "search-switch: host settings");
			});

			ctx.effect(() => installStyles("find", FIND_CSS), "search-switch: find styles");
			ctx.effect(() => installStyles("settings", ROW_CSS), "search-switch: settings row styles");

			if (ctx.locale !== undefined && typeof ctx.locale.register === "function") {
				ctx.effect(() => {
					const disposeZh = ctx.locale.register(NS, "zh", ZH);
					const disposeEn = ctx.locale.register(NS, "en", EN);
					return () => {
						disposeZh();
						disposeEn();
					};
				}, "search-switch: dictionaries");
			}

			// 功能二、三的样式随开关装卸
			ctx.effect(() => {
				let disposeHeight = null;
				let disposeActions = null;
				const sync = () => {
					const current = getSettings();
					if (current.composerHeight && disposeHeight === null) {
						disposeHeight = installStyles("height", HEIGHT_CSS);
					} else if (!current.composerHeight && disposeHeight !== null) {
						disposeHeight();
						disposeHeight = null;
						applyPin(null);
					}
					if (current.actionsLeft && disposeActions === null) {
						disposeActions = installStyles("actions", ACTIONS_CSS);
					} else if (!current.actionsLeft && disposeActions !== null) {
						disposeActions();
						disposeActions = null;
					}
				};
				sync();
				const off = subscribeSettings(sync);
				return () => {
					off();
					if (disposeHeight !== null) disposeHeight();
					if (disposeActions !== null) disposeActions();
				};
			}, "search-switch: feature styles");

			// 折叠/还原只挂在输入框上沿的横条（把手）上，见 ComposerGrip 的 onToggle；
			// 双击输入框正文不再触发，避免抢走"双击选词"。

			ctx.effect(() => {
				const onKeyDown = (event) => {
					if (event.defaultPrevented || event.isComposing) return;
					const key = typeof event.key === "string" ? event.key.toLowerCase() : "";
					if (key !== "f") return;
					if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
					if (!getSettings().search) return;
					if (mounted === 0) return;
					if (document.querySelector('[role="dialog"][aria-modal="true"], [role="menu"]') !== null) return;
					event.preventDefault();
					// Ctrl+F 搜索当前会话；Ctrl+Shift+F 搜索全部会话
					window.dispatchEvent(
						new CustomEvent(FIND_EVENT_OPEN, {
							detail: { mode: event.shiftKey ? "global" : "session" },
						}),
					);
				};
				window.addEventListener("keydown", onKeyDown, true);
				return () => window.removeEventListener("keydown", onKeyDown, true);
			}, "search-switch: Ctrl+F");

			// 输入框里的引用文本：Ctrl（Windows/Linux）/ Cmd（macOS）+点击，把引用文本作为当前会话搜索词
			ctx.effect(() => {
				const onClick = (event) => {
					if (event === null || event === undefined) return;
					if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
					if (event.button !== undefined && event.button !== 0) return;
					if (!getSettings().search) return;
					const target = event.target;
					if (target === null || target === undefined || typeof target.closest !== "function") return;
					const quote = target.closest("[data-composer-quote]");
					if (quote === null) return;
					// 引用块右上角的移除按钮不触发搜索
					if (target.closest("button") !== null) return;
					const source = quote.querySelector("[data-quote-preview-text]");
					if (source === null) return;
					// summary 引用（如 forge/review 引用）的 DOM 只含摘要，没有原文，不自动拿来搜
					if (source.children.length > 0) return;
					const query = String(source.textContent === null ? "" : source.textContent)
						.replace(/\s+/gu, " ")
						.trim();
					if (query === "") return;
					const detail = { mode: "session", query, intent: "quote", handled: false };
					window.dispatchEvent(new CustomEvent(FIND_EVENT_OPEN, { detail }));
					if (detail.handled !== true) return;
					event.preventDefault();
					event.stopPropagation();
				};
				window.addEventListener("click", onClick, true);
				return () => window.removeEventListener("click", onClick, true);
			}, "search-switch: quote click search");

			// 全局搜索：宿主会话搜索服务 + 会话列表（标题）+ 打开会话
			ctx.inject(["sessions"], (scope) => {
				scope.effect(() => {
					const service = scope.sessions;
					if (service === undefined || service === null) return undefined;
					sessionSearchService = (query, signal) => service.search(query, signal);
					sessionListSource = service.list !== undefined ? service.list : null;
					// 当前会话的整段事件窗口：搜索时不用只扫已渲染的 DOM
					sessionEventReader = (sessionId) => {
						try {
							if (typeof service.binding !== "function") return null;
							const binding = service.binding(sessionId);
							if (binding === undefined || binding === null) return null;
							const source = binding.eventSource;
							if (source === undefined || source === null || typeof source.getSnapshot !== "function") {
								return null;
							}
							const snapshot = source.getSnapshot();
							if (snapshot === undefined || snapshot === null) return null;
							return Array.isArray(snapshot.entries) ? snapshot.entries : null;
						} catch (error) {
							return null;
						}
					};
					sessionEventSubscribe = (sessionId, listener) => {
						try {
							if (typeof service.binding !== "function") return null;
							const binding = service.binding(sessionId);
							if (binding === undefined || binding === null) return null;
							const source = binding.eventSource;
							if (source === undefined || source === null || typeof source.subscribe !== "function") {
								return null;
							}
							return source.subscribe(listener);
						} catch (error) {
							return null;
						}
					};
					return () => {
						sessionSearchService = null;
						sessionListSource = null;
						sessionEventReader = null;
						sessionEventSubscribe = null;
					};
				}, "search-switch: session search");
			});

			ctx.inject(["uiWorkspace"], (scope) => {
				scope.effect(() => {
					const service = scope.uiWorkspace;
					if (service === undefined || service === null) return undefined;
					sessionOpener = (sessionId) => service.openSession(sessionId);
					return () => {
						sessionOpener = null;
					};
				}, "search-switch: open session");
			});

			// 功能四：包住宿主 `@` 源的候选，让会话候选也吃模糊匹配
			ctx.inject(["inputTriggers"], (scope) => {
				scope.effect(() => {
					const service = scope.inputTriggers;
					if (service === undefined || service === null) return undefined;
					const disposers = new Set();
					const adopt = (source) => {
						if (source === null || typeof source !== "object") return;
						if (source.trigger !== "@" || source.name !== "reference") return;
						const dispose = wrapReferenceSource(source);
						if (dispose !== null) disposers.add(dispose);
					};
					const live = service.live;
					const sources =
						live !== null && live !== undefined && Array.isArray(live.sources) ? live.sources : null;
					if (sources !== null) for (const source of [...sources]) adopt(source);
					let previousRegister = null;
					if (typeof service.registerSource === "function") {
						previousRegister = service.registerSource;
						service.registerSource = function registerSource(source) {
							const dispose = previousRegister.call(service, source);
							adopt(source);
							return dispose;
						};
					}
					return () => {
						if (previousRegister !== null) service.registerSource = previousRegister;
						for (const dispose of [...disposers]) dispose();
						disposers.clear();
					};
				}, "search-switch: fuzzy @ candidates");
			});

			ctx.slots.inject("conversation.session.header.utilities", () =>
				ctx.slots.register(
					{
						name: "conversation.session.header.utilities",
						id: "search-switch-dyb.find",
						order: 10,
						locale: NS,
						inject: () => ({
							trackPresence: (active) => {
								mounted += active ? 1 : -1;
								if (mounted < 0) mounted = 0;
							},
						}),
					},
					FindHeaderAction,
				),
			);

			ctx.slots.inject("conversation.input.overlay", () =>
				ctx.slots.register(
					{
						name: "conversation.input.overlay",
						id: "search-switch-dyb.composer-height",
						order: 50,
						locale: NS,
						inject: () => ({}),
					},
					ComposerGrip,
				),
			);

			// 设置 → 独立分区（不再塞在「通用」里的一行）
			ctx.slots.inject("settings.section", () =>
				ctx.slots.register(
					{
						name: "settings.section",
						id: "search-switch-dyb",
						order: 46,
						label: () => translate("settings.nav"),
						locale: NS,
						inject: () => ({}),
					},
					ToolkitSection,
				),
			);

			// 设置侧栏里的导航图标（没有图标时宿主会退回齿轮）
			ctx.slots.inject("settings.section.icon", () =>
				ctx.slots.register({ name: "settings.section.icon", id: "search-switch-dyb" }, (owner) => {
					const icon =
						primitives.IconSlidersTwoOutlineRegular ?? primitives.IconSearchOutlineRegular;
					return h(icon, { size: owner !== null && owner !== undefined && owner.size ? owner.size : 16 });
				}),
			);
		}

		return { inject: ["slots", "locale"], apply };
	},
});
