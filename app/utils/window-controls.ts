import type { OpenWindowItem, WindowItemMap, WindowItemTargetType } from "@/types/global.ts";

export interface WindowControlConfig<TTargetType extends WindowItemTargetType> {
	/** Unique, identifies the control in the title bar. */
	id: string;
	targetTypes: ReadonlyArray<TTargetType>;
	/** Class for the icon, active switches additionally get `<className>-active`. */
	className: string;
	/** Position from left to right, regardless of when a control becomes visible. */
	order: number;
	title: string | ((window: WindowItemMap[TTargetType]) => string);
	/** Controls are always visible by default. */
	isVisible?: (window: WindowItemMap[TTargetType]) => boolean;
	/** Makes the control a switch. */
	isActive?: (window: WindowItemMap[TTargetType]) => boolean;
	click: (window: WindowItemMap[TTargetType]) => void;
}

/** A control for any window, only `getWindowControlStates` ensures that the target type matches. */
export type WindowControl = WindowControlConfig<WindowItemTargetType>;

export interface WindowControlState {
	id: string;
	className: string;
	title: string;
	/** Undefined for controls which are not a switch. */
	isActive: boolean | undefined;
	click: () => void;
}

/** Infers the type of the window passed to the callbacks from the target types. */
export function defineWindowControl<TTargetType extends WindowItemTargetType>(
	config: WindowControlConfig<TTargetType>,
): WindowControl {
	return config as unknown as WindowControl;
}

export function getWindowControlStates(
	window: OpenWindowItem,
	controls: Iterable<WindowControl>,
): Array<WindowControlState> {
	return [...controls]
		.filter(
			(control) =>
				control.targetTypes.includes(window.targetType) && (control.isVisible?.(window) ?? true),
		)
		.sort((a, b) => a.order - b.order)
		.map((control) => ({
			id: control.id,
			className: control.className,
			title: typeof control.title === "function" ? control.title(window) : control.title,
			isActive: control.isActive?.(window),
			click() {
				control.click(window);
			},
		}));
}

const controlClassPrefix = "wb-control-";

/** Adds, updates and removes title bar controls, so that they match the given states. */
export function applyWindowControls(
	{ winbox }: OpenWindowItem,
	states: Array<WindowControlState>,
): void {
	const dom = winbox.dom as HTMLElement;
	const controlClasses = new Set(states.map(({ id }) => `${controlClassPrefix}${id}`));
	for (const element of dom.querySelectorAll(`[class*="${controlClassPrefix}"]`)) {
		if (![...element.classList].some((name) => controlClasses.has(name))) element.remove();
	}

	states.forEach(({ id, className, title, isActive, click }, index) => {
		const controlClass = `${controlClassPrefix}${id}`;
		if (dom.querySelector(`.${controlClass}`) == null)
			winbox.addControl({ index, class: `${className} ${controlClass}` });
		const element = dom.querySelector<HTMLElement>(`.${controlClass}`);
		if (element == null) return;

		element.title = title;
		element.onclick = click;
		if (isActive == null) return;
		element.classList.toggle(`${className}-active`, isActive);
		element.setAttribute("aria-pressed", String(isActive));
	});
}
