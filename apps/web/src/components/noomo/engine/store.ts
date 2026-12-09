// Per-mount stand-in for the original Pinia "sceneId" store. Sections subscribe to named
// actions (sceneCreate, cameraCreate, controlCreate, bunnyLoad, preloaderSet, triggerGoToWork)
// and are notified before the action mutates state, like $onAction.

export type StoreAction =
  | "sceneCreate"
  | "cameraCreate"
  | "controlCreate"
  | "bunnyLoad"
  | "preloaderSet"
  | "triggerGoToWork";

export interface StoreEvent {
  name: StoreAction;
  args: unknown[];
}

type Listener = (e: StoreEvent) => void;

export class Store {
  preloaderDone = false;
  private listeners: Listener[] = [];
  private dead = false;

  on(fn: Listener): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  act(name: StoreAction, ...args: unknown[]) {
    if (this.dead) return;
    for (const fn of this.listeners.slice()) {
      if (this.dead) return;
      fn({ name, args });
    }
    if (name === "preloaderSet") this.preloaderDone = Boolean(args[0]);
  }

  clear() {
    this.dead = true;
    this.listeners = [];
  }
}
