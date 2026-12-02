export interface GamepadSnapshot {
  connected: boolean;
  steerAnalog: number;
  jumpPressed: boolean;
  boostPressed: boolean;
  driftHeld: boolean;
  powerPressed: boolean;
  pausePressed: boolean;
  photoPressed: boolean;
}

const STICK_DEADZONE = 0.16;

export class GamepadController {
  private prevJump = false;
  private prevBoost = false;
  private prevPower = false;
  private prevPause = false;
  private prevPhoto = false;
  private activeGamepadIndex: number | null = null;

  public poll(): GamepadSnapshot {
    const empty: GamepadSnapshot = {
      connected: false,
      steerAnalog: 0,
      jumpPressed: false,
      boostPressed: false,
      driftHeld: false,
      powerPressed: false,
      pausePressed: false,
      photoPressed: false,
    };

    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      this.resetEdges();
      this.activeGamepadIndex = null;
      return empty;
    }

    let pads: (Gamepad | null)[];
    try {
      pads = Array.from(navigator.getGamepads());
    } catch {
      this.resetEdges();
      this.activeGamepadIndex = null;
      return empty;
    }

    const gp = this.selectGamepad(pads);
    if (!gp) {
      this.resetEdges();
      this.activeGamepadIndex = null;
      return empty;
    }

    this.activeGamepadIndex = gp.index;

    // Left stick X (axis 0) with radial deadzone + D-pad left/right fallback (buttons 14/15)
    const rawAxis = gp.axes[0] ?? 0;
    let steerAnalog = 0;
    if (Math.abs(rawAxis) > STICK_DEADZONE) {
      const sign = rawAxis < 0 ? -1 : 1;
      const mag = (Math.abs(rawAxis) - STICK_DEADZONE) / (1 - STICK_DEADZONE);
      steerAnalog = sign * Math.min(1, Math.max(0, mag));
    }

    const dpadLeft = this.isPressed(gp, 14);
    const dpadRight = this.isPressed(gp, 15);
    if (dpadLeft && !dpadRight) {
      steerAnalog = -1;
    } else if (dpadRight && !dpadLeft) {
      steerAnalog = 1;
    }

    // Standard Gamepad mapping:
    // 0: A / Cross (Jump)
    // 1: B / Circle (Drift)
    // 2: X / Square (Boost)
    // 3: Y / Triangle (Active Power)
    // 4: LB / L1 (Active Power)
    // 5: RB / R1 (Drift)
    // 7: RT / R2 (Drift)
    // 8: Back / Select (Photo)
    // 9: Start / Options (Pause)
    const jumpDown = this.isPressed(gp, 0);
    const boostDown = this.isPressed(gp, 2);
    const driftHeld =
      this.isPressed(gp, 1) ||
      this.isPressed(gp, 5) ||
      this.isPressed(gp, 7) ||
      (gp.buttons[7]?.value ?? 0) > 0.35;
    const powerDown = this.isPressed(gp, 4) || this.isPressed(gp, 3);
    const pauseDown = this.isPressed(gp, 9);
    const photoDown = this.isPressed(gp, 8);

    const jumpPressed = jumpDown && !this.prevJump;
    const boostPressed = boostDown && !this.prevBoost;
    const powerPressed = powerDown && !this.prevPower;
    const pausePressed = pauseDown && !this.prevPause;
    const photoPressed = photoDown && !this.prevPhoto;

    this.prevJump = jumpDown;
    this.prevBoost = boostDown;
    this.prevPower = powerDown;
    this.prevPause = pauseDown;
    this.prevPhoto = photoDown;

    return {
      connected: true,
      steerAnalog,
      jumpPressed,
      boostPressed,
      driftHeld,
      powerPressed,
      pausePressed,
      photoPressed,
    };
  }

  public rumble(strong: number, weak: number, durationMs = 140): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return;
    }

    let pads: (Gamepad | null)[];
    try {
      pads = Array.from(navigator.getGamepads());
    } catch {
      return;
    }

    const gp =
      (this.activeGamepadIndex !== null ? pads[this.activeGamepadIndex] : null) ??
      this.selectGamepad(pads);
    if (!gp) return;

    const clampedStrong = Math.max(0, Math.min(1, strong));
    const clampedWeak = Math.max(0, Math.min(1, weak));
    const safeDuration = Math.max(20, Math.min(2000, Math.round(durationMs)));

    try {
      const actuator = (
        gp as unknown as {
          vibrationActuator?: {
            playEffect?: (
              type: string,
              params: {
                startDelay?: number;
                duration: number;
                weakMagnitude: number;
                strongMagnitude: number;
              }
            ) => Promise<string> | void;
          };
        }
      ).vibrationActuator;

      const result = actuator?.playEffect?.('dual-rumble', {
        startDelay: 0,
        duration: safeDuration,
        weakMagnitude: clampedWeak,
        strongMagnitude: clampedStrong,
      });
      if (result && typeof (result as Promise<string>).catch === 'function') {
        void (result as Promise<string>).catch(() => undefined);
      }
    } catch {
      // Ignore browsers/controllers without dual-rumble support
    }
  }

  private selectGamepad(pads: (Gamepad | null)[]): Gamepad | null {
    if (this.activeGamepadIndex !== null) {
      const current = pads[this.activeGamepadIndex];
      if (current && current.connected) {
        return current;
      }
    }
    for (const gp of pads) {
      if (gp && gp.connected) {
        return gp;
      }
    }
    return null;
  }

  private isPressed(gp: Gamepad, index: number): boolean {
    const btn = gp.buttons[index];
    return Boolean(btn && (btn.pressed || btn.value > 0.5));
  }

  private resetEdges(): void {
    this.prevJump = false;
    this.prevBoost = false;
    this.prevPower = false;
    this.prevPause = false;
    this.prevPhoto = false;
  }
}
