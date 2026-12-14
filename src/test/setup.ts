import "@testing-library/jest-dom/vitest";

if (typeof window !== "undefined") {
  Object.defineProperty(window, "scrollTo", {
    writable: true,
    value: () => {},
  });

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });

  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};

  // jsdom não implementa IntersectionObserver; as páginas do leitor renderizam
  // de imediato nos testes, como se já estivessem na área visível.
  class ImmediateIntersectionObserver {
    private callback: IntersectionObserverCallback;
    constructor(callback: IntersectionObserverCallback) {
      this.callback = callback;
    }
    observe(element: Element) {
      this.callback(
        [
          {
            isIntersecting: true,
            target: element,
            rootBounds: { height: 800, width: 600, top: 0, left: 0, bottom: 800, right: 600, x: 0, y: 0 },
            boundingClientRect: element.getBoundingClientRect(),
            intersectionRatio: 1,
            intersectionRect: element.getBoundingClientRect(),
            time: 0,
          } as IntersectionObserverEntry,
        ],
        this as unknown as IntersectionObserver,
      );
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal("IntersectionObserver", ImmediateIntersectionObserver);
}
