export type PauseReason =
  | 'user'
  | 'settings'
  | 'pitstop'
  | 'hidden'
  | 'modal'
  | 'photo';

export type PauseChangeListener = (
  paused: boolean,
  reasons: ReadonlySet<PauseReason>
) => void;

/**
 * Reason-based pause coordinator (fixes audit defects B1 & B2).
 *
 * Instead of a blind boolean toggle that UI drawers, Escape, and tab visibility
 * can invert against each other, every pause source registers and releases its
 * own named reason. The game is paused whenever at least one reason is active.
 */
export class PauseController {
  private readonly reasons = new Set<PauseReason>();
  private readonly listeners = new Set<PauseChangeListener>();

  public addReason(reason: PauseReason): boolean {
    if (this.reasons.has(reason)) {
      return false;
    }
    this.reasons.add(reason);
    this.emit();
    return true;
  }

  public removeReason(reason: PauseReason): boolean {
    if (!this.reasons.has(reason)) {
      return false;
    }
    this.reasons.delete(reason);
    this.emit();
    return true;
  }

  public setReason(reason: PauseReason, active: boolean): boolean {
    return active ? this.addReason(reason) : this.removeReason(reason);
  }

  /**
   * Toggles ONLY the explicit `'user'` pause reason without disturbing
   * orthogonal pause reasons such as `'settings'`, `'pitstop'`, or `'hidden'`.
   * Returns the current overall `isPaused()` state.
   */
  public toggleUserPause(): boolean {
    if (this.reasons.has('user')) {
      this.reasons.delete('user');
    } else {
      this.reasons.add('user');
    }
    this.emit();
    return this.isPaused();
  }

  public isPaused(): boolean {
    return this.reasons.size > 0;
  }

  public hasReason(reason: PauseReason): boolean {
    return this.reasons.has(reason);
  }

  public getReasons(): PauseReason[] {
    return Array.from(this.reasons);
  }

  public clearAll(): void {
    if (this.reasons.size === 0) return;
    this.reasons.clear();
    this.emit();
  }

  public subscribe(cb: PauseChangeListener): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public dispose(): void {
    this.reasons.clear();
    this.listeners.clear();
  }

  private emit(): void {
    const paused = this.reasons.size > 0;
    const snapshot: ReadonlySet<PauseReason> = new Set(this.reasons);
    for (const cb of Array.from(this.listeners)) {
      try {
        cb(paused, snapshot);
      } catch {
        // Never allow a subscriber error to corrupt pause state
      }
    }
  }
}
