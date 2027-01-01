export interface ModalEntry {
  id: string;
  onClose: () => void;
  onKeyDown?: (e: KeyboardEvent) => boolean | void;
}

export type KeyDownHandler = (e: KeyboardEvent) => boolean | void;

interface RegisteredKeyHandler {
  id: number;
  priority: number;
  handler: KeyDownHandler;
}

export interface InputRouterOptions {
  /** Target EventTarget to bind keydown onto (defaults to `window` in browser). */
  target?: EventTarget | null;
  /** Automatically attach window keydown listener on construction (defaults to true). */
  autoAttach?: boolean;
}

/**
 * Stack of active UI modals/overlays. The top-most modal always owns `Escape`
 * and optional key interception before gameplay handlers run (fixes B1 & B3).
 */
export class ModalStack {
  private readonly stack: ModalEntry[] = [];

  public pushModal(
    id: string,
    onClose: () => void,
    onKeyDown?: (e: KeyboardEvent) => boolean | void
  ): void {
    const existingIdx = this.stack.findIndex((entry) => entry.id === id);
    if (existingIdx >= 0) {
      this.stack.splice(existingIdx, 1);
    }
    this.stack.push({ id, onClose, onKeyDown });
  }

  public popModal(id?: string): ModalEntry | null {
    if (this.stack.length === 0) return null;
    if (id === undefined) {
      return this.stack.pop() ?? null;
    }
    const idx = this.stack.findIndex((entry) => entry.id === id);
    if (idx < 0) return null;
    const [removed] = this.stack.splice(idx, 1);
    return removed ?? null;
  }

  public topModal(): ModalEntry | null {
    return this.stack.length > 0 ? this.stack[this.stack.length - 1] : null;
  }

  public hasOpenModal(): boolean {
    return this.stack.length > 0;
  }

  public hasModal(id: string): boolean {
    return this.stack.some((entry) => entry.id === id);
  }

  public getModalIds(): string[] {
    return this.stack.map((entry) => entry.id);
  }

  public clearModals(): void {
    this.stack.length = 0;
  }
}

function getElementFromTarget(target: EventTarget | null): HTMLElement | null {
  if (!target || typeof target !== 'object') return null;
  const candidate = target as Partial<HTMLElement>;
  if (typeof candidate.tagName === 'string') {
    return candidate as HTMLElement;
  }
  return null;
}

/**
 * Returns true if the active/event target is a text-entry or form-selection
 * control where typing, arrows, digits, Space, Enter, and Tab must belong to the control.
 */
export function isEditableFormControl(target: EventTarget | null): boolean {
  const el = getElementFromTarget(target);
  if (!el) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (el.isContentEditable) {
    return true;
  }
  return false;
}

/**
 * Returns true if the focused/event target is an interactive button/link/control
 * where native Tab, Enter, and Space keyboard activation must be preserved.
 */
export function isInteractiveControl(target: EventTarget | null): boolean {
  if (isEditableFormControl(target)) return true;
  const el = getElementFromTarget(target);
  if (!el) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') {
    return true;
  }
  const role =
    typeof el.getAttribute === 'function' ? el.getAttribute('role')?.toLowerCase() : null;
  if (
    role === 'button' ||
    role === 'link' ||
    role === 'tab' ||
    role === 'checkbox' ||
    role === 'switch' ||
    role === 'radio' ||
    role === 'menuitem' ||
    role === 'option' ||
    role === 'slider'
  ) {
    return true;
  }
  return false;
}

/**
 * Single `window` `keydown` coordinator with a ModalStack and priority-ordered
 * handlers (fixes B1, B2, B3, and keyboard accessibility Tab/Space/Enter focus).
 */
export class InputRouter {
  private readonly modalStack = new ModalStack();
  private readonly handlers: RegisteredKeyHandler[] = [];
  private nextHandlerId = 1;
  private target: EventTarget | null;
  private attached = false;
  private disposed = false;

  private readonly onKeyDownBound = (event: Event): void => {
    this.handleKeyDown(event as KeyboardEvent);
  };

  constructor(options?: InputRouterOptions) {
    this.target =
      options && 'target' in options
        ? (options.target ?? null)
        : typeof window !== 'undefined'
          ? window
          : null;
    if (options?.autoAttach !== false && this.target) {
      this.attach(this.target);
    }
  }

  public attach(target?: EventTarget | null): void {
    if (this.disposed) return;
    const nextTarget =
      target !== undefined
        ? target
        : (this.target ?? (typeof window !== 'undefined' ? window : null));
    if (this.attached && this.target === nextTarget) return;
    this.detach();
    this.target = nextTarget;
    if (this.target) {
      this.target.addEventListener('keydown', this.onKeyDownBound);
      this.attached = true;
    }
  }

  public detach(): void {
    if (this.attached && this.target) {
      this.target.removeEventListener('keydown', this.onKeyDownBound);
    }
    this.attached = false;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.detach();
    this.handlers.length = 0;
    this.modalStack.clearModals();
  }

  public getModalStack(): ModalStack {
    return this.modalStack;
  }

  public pushModal(
    id: string,
    onClose: () => void,
    onKeyDown?: (e: KeyboardEvent) => boolean | void
  ): void {
    this.modalStack.pushModal(id, onClose, onKeyDown);
  }

  public popModal(id?: string): ModalEntry | null {
    return this.modalStack.popModal(id);
  }

  public topModal(): ModalEntry | null {
    return this.modalStack.topModal();
  }

  public hasOpenModal(): boolean {
    return this.modalStack.hasOpenModal();
  }

  public hasModal(id: string): boolean {
    return this.modalStack.hasModal(id);
  }

  public getModalIds(): string[] {
    return this.modalStack.getModalIds();
  }

  public clearModals(): void {
    this.modalStack.clearModals();
  }

  /**
   * Registers a `keydown` handler. Higher numeric `priority` runs first.
   * Return `true` from the handler to consume the event and stop propagation
   * to lower-priority handlers.
   */
  public registerKeyHandler(priority: number, handler: KeyDownHandler): () => void {
    const id = this.nextHandlerId++;
    this.handlers.push({ id, priority, handler });
    this.handlers.sort((a, b) => b.priority - a.priority || a.id - b.id);
    return () => {
      const idx = this.handlers.findIndex((item) => item.id === id);
      if (idx >= 0) {
        this.handlers.splice(idx, 1);
      }
    };
  }

  /**
   * Dispatches a KeyboardEvent through:
   *  1) Focused form-control / native keyboard accessibility guards
   *  2) Active top modal (`Escape` closes & consumes immediately; custom modal key handler next)
   *  3) Priority-sorted registered handlers (first handler returning `true` consumes)
   */
  public handleKeyDown(e: KeyboardEvent): boolean {
    if (this.disposed) return false;

    const activeEl =
      typeof document !== 'undefined' ? (document.activeElement as EventTarget | null) : null;
    const focusTarget = e.target ?? activeEl;
    const isEscape = e.code === 'Escape' || e.key === 'Escape';
    const isTabSpaceOrEnter =
      e.code === 'Tab' ||
      e.key === 'Tab' ||
      e.code === 'Space' ||
      e.key === ' ' ||
      e.code === 'Enter' ||
      e.key === 'Enter';

    const editableFocused =
      isEditableFormControl(focusTarget) ||
      (activeEl !== focusTarget && isEditableFormControl(activeEl));
    const interactiveFocused =
      editableFocused ||
      isInteractiveControl(focusTarget) ||
      (activeEl !== focusTarget && isInteractiveControl(activeEl));

    // 1) Top modal owns Escape (even if focus is on a button/input inside the modal)
    const top = this.modalStack.topModal();
    if (top) {
      if (isEscape) {
        if (!e.repeat) {
          e.preventDefault();
          e.stopPropagation();
          this.modalStack.popModal(top.id);
          try {
            top.onClose();
          } catch {
            // Isolate modal close failures
          }
        }
        return true;
      }

      // Let focused inputs/selects/textareas handle typing & navigation natively
      if (editableFocused) {
        return false;
      }
      // Let focused buttons/links activate natively via Space/Enter and move focus via Tab
      if (interactiveFocused && isTabSpaceOrEnter) {
        return false;
      }

      if (top.onKeyDown) {
        const consumed = top.onKeyDown(e);
        if (consumed === true) {
          e.stopPropagation();
          return true;
        }
      }
    }

    // 2) Respect focused form & interactive elements outside modals so WCAG keyboard UX works
    if (editableFocused && !isEscape) {
      return false;
    }
    if (interactiveFocused && isTabSpaceOrEnter) {
      return false;
    }

    // 3) Dispatch to priority-sorted handlers
    const snapshot = [...this.handlers];
    for (const entry of snapshot) {
      if (this.disposed) break;
      try {
        const consumed = entry.handler(e);
        if (consumed === true) {
          return true;
        }
      } catch {
        // Isolate handler errors so other handlers stay responsive
      }
    }

    return false;
  }
}
