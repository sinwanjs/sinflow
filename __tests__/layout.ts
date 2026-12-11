type Box = { x: number; y: number; width: number; height: number };

export type LayoutStub = {
  size?: (element: HTMLElement) => { width: number; height: number } | null;
  box?: (element: HTMLElement) => Box | null;
};

/** Gives elements of the current window the sizes and boxes happy-dom cannot compute; a new window starts clean. */
export function stubLayout(stub: LayoutStub): void {
  const size = (element: HTMLElement) => stub.size?.(element) ?? { width: 0, height: 0 };
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return size(this).width;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return size(this).height;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return size(this).width;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return size(this).height;
    },
  });
  HTMLElement.prototype.getBoundingClientRect = function getBox(this: HTMLElement) {
    const box = stub.box?.(this) ?? { x: 0, y: 0, ...size(this) };
    return new DOMRect(box.x, box.y, box.width, box.height);
  };
}

/** A layout where nodes are 100 by 40, the pane is 800 by 600, and handles sit on the middle of their side, 10 by 8. */
export function standardLayout(): void {
  stubLayout({
    size: (element) => {
      if (element.classList.contains("sinflow__node")) return { width: 100, height: 40 };
      if (element.classList.contains("sinflow")) return { width: 800, height: 600 };
      return null;
    },
    box: (element) => {
      if (!element.classList.contains("sinflow__handle")) return null;
      const side = element.dataset.handlepos;
      if (side === "top") return { x: 45, y: -4, width: 10, height: 8 };
      if (side === "bottom") return { x: 45, y: 36, width: 10, height: 8 };
      if (side === "left") return { x: -5, y: 16, width: 10, height: 8 };
      return { x: 95, y: 16, width: 10, height: 8 };
    },
  });
}

type ObserverRecord = { callback: ResizeObserverCallback; observer: ResizeObserver; targets: Set<Element> };

const observers: ObserverRecord[] = [];

/** A ResizeObserver whose callbacks the test runs with `resizeAll()`. */
export class FakeResizeObserver implements ResizeObserver {
  readonly #record: ObserverRecord;

  constructor(callback: ResizeObserverCallback) {
    this.#record = { callback, observer: this, targets: new Set() };
    observers.push(this.#record);
  }

  observe(target: Element): void {
    this.#record.targets.add(target);
  }

  unobserve(target: Element): void {
    this.#record.targets.delete(target);
  }

  disconnect(): void {
    this.#record.targets.clear();
  }
}

/** Runs the callback of every fake observer that still observes something. */
export function resizeAll(): void {
  for (const record of observers) if (record.targets.size > 0) record.callback([], record.observer);
}

/** How many elements the fake observers watch. */
export function observedCount(): number {
  return observers.reduce((total, record) => total + record.targets.size, 0);
}

/** Forgets every fake observer. */
export function resetObservers(): void {
  observers.length = 0;
}
