export interface GamepadSnapshot {
  connected: boolean;
  deviceName: string;
  transport: 'gamepad' | 'webhid' | 'none';
  mapping: string;
  steerAnalog: number;
  leftStickY: number;
  rightStickX: number;
  rightStickY: number;
  jumpPressed: boolean;
  boostPressed: boolean;
  driftHeld: boolean;
  powerPressed: boolean;
  pausePressed: boolean;
  photoPressed: boolean;
  // Menu navigation edge-triggered controls (works on Title, Garage, Pit-Stop, Pause, Podium!)
  navLeft: boolean;
  navRight: boolean;
  navUp: boolean;
  navDown: boolean;
  confirmPressed: boolean;
  backPressed: boolean;
  garagePressed: boolean;
  settingsPressed: boolean;
  prevCoursePressed: boolean;
  nextCoursePressed: boolean;
  lastActionLabel: string;
}

export interface GamepadStatusInfo {
  connected: boolean;
  deviceName: string;
  transport: 'gamepad' | 'webhid' | 'none';
  mapping: string;
  steer: number;
  lastActionLabel: string;
  webHidSupported: boolean;
}

interface HIDInputReportEventLike extends Event {
  reportId: number;
  data: DataView;
}

interface HIDDeviceLike {
  vendorId: number;
  productId: number;
  productName?: string;
  opened: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: BufferSource): Promise<void>;
  addEventListener(type: 'inputreport', listener: (ev: HIDInputReportEventLike) => void): void;
  removeEventListener(type: 'inputreport', listener: (ev: HIDInputReportEventLike) => void): void;
}

interface NavigatorHIDLike {
  getDevices(): Promise<HIDDeviceLike[]>;
  requestDevice(options: { filters: Array<{ vendorId?: number; productId?: number }> }): Promise<HIDDeviceLike[]>;
  addEventListener?(type: 'connect' | 'disconnect', listener: (ev: Event & { device?: HIDDeviceLike }) => void): void;
}

interface RawButtonState {
  steerX: number;
  stickY: number;
  rightX: number;
  rightY: number;
  dpadLeft: boolean;
  dpadRight: boolean;
  dpadUp: boolean;
  dpadDown: boolean;
  a: boolean;
  b: boolean;
  x: boolean;
  y: boolean;
  l1: boolean;
  r1: boolean;
  l2: boolean;
  r2: boolean;
  back: boolean;
  start: boolean;
  capture: boolean;
  assistant: boolean;
}

const STICK_DEADZONE = 0.16;
const NAV_DEADZONE = 0.52;
const NAV_REPEAT_INITIAL_MS = 340;
const NAV_REPEAT_MS = 145;
const STADIA_VID = 0x18d1;
const STADIA_PID = 0x9400;

function emptyRawState(): RawButtonState {
  return {
    steerX: 0,
    stickY: 0,
    rightX: 0,
    rightY: 0,
    dpadLeft: false,
    dpadRight: false,
    dpadUp: false,
    dpadDown: false,
    a: false,
    b: false,
    x: false,
    y: false,
    l1: false,
    r1: false,
    l2: false,
    r2: false,
    back: false,
    start: false,
    capture: false,
    assistant: false,
  };
}

function applyDeadzone(raw: number, dz = STICK_DEADZONE): number {
  if (!Number.isFinite(raw) || Math.abs(raw) <= dz) return 0;
  const sign = raw < 0 ? -1 : 1;
  const mag = (Math.abs(raw) - dz) / (1 - dz);
  return sign * Math.min(1, Math.max(0, mag));
}

function isStadiaId(id: string): boolean {
  const lower = id.toLowerCase();
  return lower.includes('stadia') || (lower.includes('18d1') && lower.includes('9400'));
}

export class GamepadController {
  private prevJump = false;
  private prevBoost = false;
  private prevPower = false;
  private prevPause = false;
  private prevPhoto = false;
  private prevConfirm = false;
  private prevBack = false;
  private prevGarage = false;
  private prevSettings = false;
  private prevCoursePrev = false;
  private prevCourseNext = false;

  private navDirPrev: 'none' | 'left' | 'right' | 'up' | 'down' = 'none';
  private navNextRepeatAt = 0;

  private activeGamepadIndex: number | null = null;
  private lastActionLabel = 'Ready';
  private lastConnected = false;
  private lastDeviceName = '';
  private lastTransport: 'gamepad' | 'webhid' | 'none' = 'none';
  private lastMapping = '';
  private lastSteer = 0;

  // Direct Chrome/Edge WebHID Google Stadia Controller fallback (0x18d1:0x9400)
  private hidDevice: HIDDeviceLike | null = null;
  private hidState: RawButtonState = emptyRawState();
  private hidLastPacketAt = 0;
  private hidRumbleTimer: number | null = null;
  private readonly onHidInputReportBound: (ev: HIDInputReportEventLike) => void;
  private readonly onGamepadConnectedBound: (ev: GamepadEvent) => void;
  private readonly onGamepadDisconnectedBound: (ev: GamepadEvent) => void;

  constructor() {
    this.onHidInputReportBound = (ev: HIDInputReportEventLike) => this.handleStadiaHidReport(ev);
    this.onGamepadConnectedBound = (ev: GamepadEvent) => {
      if (ev.gamepad && this.isUsableGamepad(ev.gamepad)) {
        this.activeGamepadIndex = ev.gamepad.index;
        this.lastActionLabel = 'Connected!';
      }
    };
    this.onGamepadDisconnectedBound = (ev: GamepadEvent) => {
      if (ev.gamepad && this.activeGamepadIndex === ev.gamepad.index) {
        this.activeGamepadIndex = null;
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('gamepadconnected', this.onGamepadConnectedBound);
      window.addEventListener('gamepaddisconnected', this.onGamepadDisconnectedBound);
      void this.autoReconnectAuthorizedStadiaHid();
    }
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('gamepadconnected', this.onGamepadConnectedBound);
      window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnectedBound);
    }
    this.detachHidDevice();
  }

  public isWebHidSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean(this.getNavigatorHid());
  }

  public getStatus(): GamepadStatusInfo {
    return {
      connected: this.lastConnected,
      deviceName: this.lastDeviceName,
      transport: this.lastTransport,
      mapping: this.lastMapping,
      steer: this.lastSteer,
      lastActionLabel: this.lastActionLabel,
      webHidSupported: this.isWebHidSupported(),
    };
  }

  /**
   * Prompts Chrome / Edge WebHID picker filtered directly to the Google Stadia Controller (18d1:9400),
   * enabling full input + Capture/Assistant buttons + native rumble even if macOS/browser doesn't
   * expose the Stadia controller through navigator.getGamepads().
   */
  public async connectWebHidStadia(): Promise<{ ok: boolean; message: string }> {
    const hid = this.getNavigatorHid();
    if (!hid) {
      return {
        ok: false,
        message: 'Direct USB/HID connect requires Chrome or Edge. Plug in or pair via Bluetooth and press any button!',
      };
    }
    try {
      const devices = await hid.requestDevice({
        filters: [{ vendorId: STADIA_VID, productId: STADIA_PID }],
      });
      if (!devices || devices.length === 0) {
        return { ok: false, message: 'No Stadia Controller selected.' };
      }
      await this.attachHidDevice(devices[0]);
      this.lastActionLabel = 'Stadia USB/HID Linked!';
      return {
        ok: true,
        message: `Connected: ${devices[0].productName || 'Google Stadia Controller'} (WebHID)`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not open Stadia Controller.';
      return { ok: false, message: msg };
    }
  }

  private async autoReconnectAuthorizedStadiaHid(): Promise<void> {
    const hid = this.getNavigatorHid();
    if (!hid) return;
    try {
      const existing = await hid.getDevices();
      const stadia = existing.find(
        (d) => d.vendorId === STADIA_VID && d.productId === STADIA_PID
      );
      if (stadia) {
        await this.attachHidDevice(stadia);
      }
      hid.addEventListener?.('connect', (ev) => {
        const d = ev.device;
        if (d && d.vendorId === STADIA_VID && d.productId === STADIA_PID) {
          void this.attachHidDevice(d);
        }
      });
      hid.addEventListener?.('disconnect', (ev) => {
        if (ev.device && ev.device === this.hidDevice) {
          this.detachHidDevice();
        }
      });
    } catch {
      // Ignore silent WebHID auto-reconnect errors
    }
  }

  private async attachHidDevice(device: HIDDeviceLike): Promise<void> {
    if (this.hidDevice === device && device.opened) return;
    this.detachHidDevice();
    try {
      if (!device.opened) {
        await device.open();
      }
      this.hidDevice = device;
      this.hidState = emptyRawState();
      this.hidLastPacketAt = performance.now();
      device.addEventListener('inputreport', this.onHidInputReportBound);
    } catch {
      this.hidDevice = null;
    }
  }

  private detachHidDevice(): void {
    if (this.hidRumbleTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.hidRumbleTimer);
      this.hidRumbleTimer = null;
    }
    if (this.hidDevice) {
      try {
        this.hidDevice.removeEventListener('inputreport', this.onHidInputReportBound);
      } catch {
        // Ignore cleanup errors
      }
      this.hidDevice = null;
      this.hidState = emptyRawState();
    }
  }

  /**
   * Exact SDL3 `SDL_hidapi_stadia.c` reportId 0x03 byte layout (10-byte / 11-byte USB & BLE firmware).
   * Note: WebHID strips reportId into `ev.reportId`, so `bytes[0]` corresponds to SDL's `data[1]`.
   */
  private handleStadiaHidReport(ev: HIDInputReportEventLike): void {
    if (ev.reportId !== 0x03 || ev.data.byteLength < 9) return;
    const b = new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength);
    const hat = b[0] & 0x0f;
    const btnLo = b[1];
    const btnHi = b[2];

    const decodeStick = (raw: number): number => {
      if (raw === 0x80) return 0;
      return Math.max(-1, Math.min(1, (raw - 128) / 127));
    };

    this.hidState = {
      steerX: decodeStick(b[3]),
      stickY: decodeStick(b[4]),
      rightX: decodeStick(b[5]),
      rightY: decodeStick(b[6]),
      dpadUp: hat === 0 || hat === 1 || hat === 7,
      dpadRight: hat === 1 || hat === 2 || hat === 3,
      dpadDown: hat === 3 || hat === 4 || hat === 5,
      dpadLeft: hat === 5 || hat === 6 || hat === 7,
      capture: (btnLo & 0x01) !== 0,
      assistant: (btnLo & 0x02) !== 0,
      start: (btnLo & 0x20) !== 0,
      back: (btnLo & 0x40) !== 0,
      a: (btnHi & 0x40) !== 0,
      b: (btnHi & 0x20) !== 0,
      x: (btnHi & 0x10) !== 0,
      y: (btnHi & 0x08) !== 0,
      l1: (btnHi & 0x04) !== 0,
      r1: (btnHi & 0x02) !== 0,
      l2: b[7] > 80,
      r2: b[8] > 80,
    };
    this.hidLastPacketAt = performance.now();
  }

  public poll(): GamepadSnapshot {
    const empty: GamepadSnapshot = {
      connected: false,
      deviceName: '',
      transport: 'none',
      mapping: '',
      steerAnalog: 0,
      leftStickY: 0,
      rightStickX: 0,
      rightStickY: 0,
      jumpPressed: false,
      boostPressed: false,
      driftHeld: false,
      powerPressed: false,
      pausePressed: false,
      photoPressed: false,
      navLeft: false,
      navRight: false,
      navUp: false,
      navDown: false,
      confirmPressed: false,
      backPressed: false,
      garagePressed: false,
      settingsPressed: false,
      prevCoursePressed: false,
      nextCoursePressed: false,
      lastActionLabel: '',
    };

    let gp: Gamepad | null = null;
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      try {
        const pads = Array.from(navigator.getGamepads());
        gp = this.selectGamepad(pads);
      } catch {
        gp = null;
      }
    }

    const hidReady = Boolean(this.hidDevice && this.hidDevice.opened);

    if (!gp && !hidReady) {
      this.resetEdges();
      this.activeGamepadIndex = null;
      this.lastConnected = false;
      this.lastDeviceName = '';
      this.lastTransport = 'none';
      this.lastMapping = '';
      this.lastSteer = 0;
      return empty;
    }

    let raw: RawButtonState;
    let deviceName = '';
    let transport: 'gamepad' | 'webhid' = 'gamepad';
    let mapping = '';

    if (gp) {
      this.activeGamepadIndex = gp.index;
      raw = this.readGamepadRaw(gp);
      deviceName = this.formatDeviceName(gp.id);
      mapping = gp.mapping || 'raw-hid';
      transport = 'gamepad';

      // If WebHID Stadia is ALSO open, merge its extra Capture/Assistant buttons + any HID input!
      if (hidReady) {
        raw = this.mergeRawStates(raw, this.hidState);
        if (this.hidLastPacketAt > 0 && isStadiaId(gp.id)) {
          mapping = `${mapping}+webhid`;
        }
      }
    } else {
      raw = this.hidState;
      deviceName = this.formatDeviceName(this.hidDevice?.productName || 'Google Stadia Controller');
      transport = 'webhid';
      mapping = 'stadia-webhid';
    }

    let steerAnalog = applyDeadzone(raw.steerX, STICK_DEADZONE);
    if (raw.dpadLeft && !raw.dpadRight) {
      steerAnalog = -1;
    } else if (raw.dpadRight && !raw.dpadLeft) {
      steerAnalog = 1;
    }
    let leftStickY = applyDeadzone(raw.stickY, STICK_DEADZONE);
    if (raw.dpadUp && !raw.dpadDown) {
      leftStickY = -1;
    } else if (raw.dpadDown && !raw.dpadUp) {
      leftStickY = 1;
    }
    const rightStickX = applyDeadzone(raw.rightX, STICK_DEADZONE);
    const rightStickY = applyDeadzone(raw.rightY, STICK_DEADZONE);

    // Gameplay mappings (super intuitive on Stadia, Xbox, PlayStation, Switch Pro!)
    const jumpDown = raw.a;
    const boostDown = raw.x;
    const driftHeld = raw.b || raw.r1 || raw.r2;
    const powerDown = raw.y || raw.l1 || raw.l2 || raw.assistant;
    const pauseDown = raw.start;
    const photoDown = raw.back || raw.capture;

    // Menu navigation actions
    const confirmDown = raw.a || raw.start;
    const backDown = raw.b;
    const garageDown = raw.y;
    const settingsDown = raw.x || raw.back;
    const prevCourseDown = raw.l1;
    const nextCourseDown = raw.r1;

    const jumpPressed = jumpDown && !this.prevJump;
    const boostPressed = boostDown && !this.prevBoost;
    const powerPressed = powerDown && !this.prevPower;
    const pausePressed = pauseDown && !this.prevPause;
    const photoPressed = photoDown && !this.prevPhoto;
    const confirmPressed = confirmDown && !this.prevConfirm;
    const backPressed = backDown && !this.prevBack;
    const garagePressed = garageDown && !this.prevGarage;
    const settingsPressed = settingsDown && !this.prevSettings;
    const prevCoursePressed = prevCourseDown && !this.prevCoursePrev;
    const nextCoursePressed = nextCourseDown && !this.prevCourseNext;

    this.prevJump = jumpDown;
    this.prevBoost = boostDown;
    this.prevPower = powerDown;
    this.prevPause = pauseDown;
    this.prevPhoto = photoDown;
    this.prevConfirm = confirmDown;
    this.prevBack = backDown;
    this.prevGarage = garageDown;
    this.prevSettings = settingsDown;
    this.prevCoursePrev = prevCourseDown;
    this.prevCourseNext = nextCourseDown;

    // Directional menu navigation with clean repeat delay
    let curNav: 'none' | 'left' | 'right' | 'up' | 'down' = 'none';
    if (raw.dpadLeft || raw.steerX < -NAV_DEADZONE) {
      curNav = 'left';
    } else if (raw.dpadRight || raw.steerX > NAV_DEADZONE) {
      curNav = 'right';
    } else if (raw.dpadUp || raw.stickY < -NAV_DEADZONE) {
      curNav = 'up';
    } else if (raw.dpadDown || raw.stickY > NAV_DEADZONE) {
      curNav = 'down';
    }

    const nowMs = performance.now();
    let navLeft = false;
    let navRight = false;
    let navUp = false;
    let navDown = false;
    if (curNav !== 'none') {
      const fireNav =
        curNav !== this.navDirPrev || nowMs >= this.navNextRepeatAt;
      if (fireNav) {
        navLeft = curNav === 'left';
        navRight = curNav === 'right';
        navUp = curNav === 'up';
        navDown = curNav === 'down';
        this.navNextRepeatAt =
          nowMs + (curNav !== this.navDirPrev ? NAV_REPEAT_INITIAL_MS : NAV_REPEAT_MS);
      }
    }
    this.navDirPrev = curNav;

    // Update live tester readout label for Settings UI
    if (jumpPressed) this.lastActionLabel = 'A (Jump / OK)';
    else if (backPressed) this.lastActionLabel = 'B (Drift / Back)';
    else if (boostPressed) this.lastActionLabel = 'X (Boost)';
    else if (garagePressed) this.lastActionLabel = 'Y (Power / Garage)';
    else if (raw.r1 || raw.r2) this.lastActionLabel = 'R1 / R2 (Drift)';
    else if (raw.l1 || raw.l2) this.lastActionLabel = 'L1 / L2 (Power)';
    else if (pausePressed) this.lastActionLabel = 'Menu / Start';
    else if (photoPressed) this.lastActionLabel = 'Options / Capture';
    else if (raw.dpadLeft) this.lastActionLabel = 'D-Pad Left';
    else if (raw.dpadRight) this.lastActionLabel = 'D-Pad Right';
    else if (Math.abs(steerAnalog) > 0.25) {
      this.lastActionLabel = steerAnalog < 0 ? 'Stick Left' : 'Stick Right';
    }

    this.lastConnected = true;
    this.lastDeviceName = deviceName;
    this.lastTransport = transport;
    this.lastMapping = mapping;
    this.lastSteer = steerAnalog;

    return {
      connected: true,
      deviceName,
      transport,
      mapping,
      steerAnalog,
      leftStickY,
      rightStickX,
      rightStickY,
      jumpPressed,
      boostPressed,
      driftHeld,
      powerPressed,
      pausePressed,
      photoPressed,
      navLeft,
      navRight,
      navUp,
      navDown,
      confirmPressed,
      backPressed,
      garagePressed,
      settingsPressed,
      prevCoursePressed,
      nextCoursePressed,
      lastActionLabel: this.lastActionLabel,
    };
  }

  public rumble(strong: number, weak: number, durationMs = 140): void {
    const clampedStrong = Math.max(0, Math.min(1, strong));
    const clampedWeak = Math.max(0, Math.min(1, weak));
    const safeDuration = Math.max(20, Math.min(2000, Math.round(durationMs)));

    // 1) Try native WebHID Stadia rumble output report (0x05) if open
    if (this.hidDevice && this.hidDevice.opened) {
      const low = Math.round(clampedStrong * 0xffff);
      const high = Math.round(clampedWeak * 0xffff);
      const packet = new Uint8Array([low & 0xff, (low >> 8) & 0xff, high & 0xff, (high >> 8) & 0xff]);
      try {
        void this.hidDevice.sendReport(0x05, packet).catch(() => undefined);
        if (this.hidRumbleTimer !== null && typeof window !== 'undefined') {
          window.clearTimeout(this.hidRumbleTimer);
        }
        if (typeof window !== 'undefined') {
          this.hidRumbleTimer = window.setTimeout(() => {
            if (this.hidDevice && this.hidDevice.opened) {
              void this.hidDevice.sendReport(0x05, new Uint8Array([0, 0, 0, 0])).catch(() => undefined);
            }
          }, safeDuration);
        }
      } catch {
        // Fall through to standard Gamepad API rumble
      }
    }

    // 2) Standard Gamepad API dual-rumble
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

  private readGamepadRaw(gp: Gamepad): RawButtonState {
    const isStandard = gp.mapping === 'standard';
    const isStadiaRaw = !isStandard && isStadiaId(gp.id);

    const steerX = gp.axes[0] ?? 0;
    const stickY = gp.axes[1] ?? 0;
    const rightX = gp.axes[2] ?? 0;
    const rightY = gp.axes[3] ?? 0;

    // D-pad: standard buttons[12..15] OR raw HID 8-way hat axis (axes[9] on Chrome/Firefox/macOS!)
    let dpadUp = this.isPressed(gp, 12);
    let dpadDown = this.isPressed(gp, 13);
    let dpadLeft = this.isPressed(gp, 14);
    let dpadRight = this.isPressed(gp, 15);

    if (!isStandard) {
      // Classic HID 8-way hat switch sits at axes[9] on Chrome/macOS non-standard mappings.
      // Valid 8 directions are [-1.0, -0.714, -0.429, -0.143, +0.143, +0.429, +0.714, +1.0];
      // neutral is ~3.2857 (and 0.0 means uninitialized/resting, NOT Down!).
      if (gp.axes.length >= 10) {
        const hatVal = gp.axes[9];
        if (Number.isFinite(hatVal) && Math.abs(hatVal) > 0.05 && Math.abs(hatVal) <= 1.05) {
          if (hatVal < -0.58 || hatVal > 0.85) dpadUp = true;
          if (hatVal > -0.85 && hatVal < -0.05) dpadRight = true;
          if (hatVal > -0.28 && hatVal < 0.58) dpadDown = true;
          if (hatVal > 0.28 && hatVal <= 1.05) dpadLeft = true;
        }
      } else if (gp.axes.length >= 8) {
        // Linux / Firefox 2-axis digital D-pad on axes[6] (X) and axes[7] (Y), resting at 0.0
        if ((gp.axes[6] ?? 0) < -0.5) dpadLeft = true;
        if ((gp.axes[6] ?? 0) > 0.5) dpadRight = true;
        if ((gp.axes[7] ?? 0) < -0.5) dpadUp = true;
        if ((gp.axes[7] ?? 0) > 0.5) dpadDown = true;
      }
    }

    if (isStadiaRaw) {
      // Raw Stadia HID (Firefox / non-standard macOS/Linux):
      // Buttons: 0=A, 1=B, 2=X, 3=Y, 4=L1, 5=R1, 6=Back/Options (or L2), 7=Start/Menu (or R2), 8=Back/Guide, 9=Start
      // Analog triggers on axes[4] / axes[5] (often -1 resting -> +1 pressed) or buttons[6]/buttons[7]/buttons[11]/buttons[12]
      const trig4 = gp.axes.length > 4 ? gp.axes[4] : -1;
      const trig5 = gp.axes.length > 5 ? gp.axes[5] : -1;
      const l2 = this.isPressed(gp, 12) || (trig5 > 0.25 && trig5 <= 1.05);
      const r2 = this.isPressed(gp, 11) || (trig4 > 0.25 && trig4 <= 1.05);
      return {
        steerX,
        stickY,
        rightX,
        rightY,
        dpadUp,
        dpadDown,
        dpadLeft,
        dpadRight,
        a: this.isPressed(gp, 0),
        b: this.isPressed(gp, 1),
        x: this.isPressed(gp, 2),
        y: this.isPressed(gp, 3),
        l1: this.isPressed(gp, 4),
        r1: this.isPressed(gp, 5),
        l2,
        r2,
        back: this.isPressed(gp, 6) || this.isPressed(gp, 8),
        start: this.isPressed(gp, 7) || this.isPressed(gp, 9),
        capture: this.isPressed(gp, 15) || this.isPressed(gp, 17),
        assistant: this.isPressed(gp, 16) || this.isPressed(gp, 18),
      };
    }

    // Standard Gamepad mapping (Stadia flashed BLE/USB in Chrome/Edge/Safari, Xbox, DualSense, Switch Pro)
    return {
      steerX,
      stickY,
      rightX,
      rightY,
      dpadUp,
      dpadDown,
      dpadLeft,
      dpadRight,
      a: this.isPressed(gp, 0),
      b: this.isPressed(gp, 1),
      x: this.isPressed(gp, 2),
      y: this.isPressed(gp, 3),
      l1: this.isPressed(gp, 4),
      r1: this.isPressed(gp, 5),
      l2: this.isPressed(gp, 6) || (gp.buttons[6]?.value ?? 0) > 0.35,
      r2: this.isPressed(gp, 7) || (gp.buttons[7]?.value ?? 0) > 0.35,
      back: this.isPressed(gp, 8),
      start: this.isPressed(gp, 9),
      capture: this.isPressed(gp, 17),
      assistant: this.isPressed(gp, 18),
    };
  }

  private mergeRawStates(a: RawButtonState, b: RawButtonState): RawButtonState {
    return {
      steerX: Math.abs(b.steerX) > Math.abs(a.steerX) ? b.steerX : a.steerX,
      stickY: Math.abs(b.stickY) > Math.abs(a.stickY) ? b.stickY : a.stickY,
      rightX: Math.abs(b.rightX) > Math.abs(a.rightX) ? b.rightX : a.rightX,
      rightY: Math.abs(b.rightY) > Math.abs(a.rightY) ? b.rightY : a.rightY,
      dpadLeft: a.dpadLeft || b.dpadLeft,
      dpadRight: a.dpadRight || b.dpadRight,
      dpadUp: a.dpadUp || b.dpadUp,
      dpadDown: a.dpadDown || b.dpadDown,
      a: a.a || b.a,
      b: a.b || b.b,
      x: a.x || b.x,
      y: a.y || b.y,
      l1: a.l1 || b.l1,
      r1: a.r1 || b.r1,
      l2: a.l2 || b.l2,
      r2: a.r2 || b.r2,
      back: a.back || b.back,
      start: a.start || b.start,
      capture: a.capture || b.capture,
      assistant: a.assistant || b.assistant,
    };
  }

  private isUsableGamepad(gp: Gamepad | null): gp is Gamepad {
    return Boolean(gp && gp.connected && (gp.axes.length >= 2 || gp.buttons.length >= 6));
  }

  private hasActiveInput(gp: Gamepad): boolean {
    for (let i = 0; i < Math.min(4, gp.axes.length); i++) {
      if (Math.abs(gp.axes[i] ?? 0) > 0.25) return true;
    }
    for (let i = 0; i < gp.buttons.length; i++) {
      if (this.isPressed(gp, i)) return true;
    }
    return false;
  }

  private selectGamepad(pads: (Gamepad | null)[]): Gamepad | null {
    // 1) If ANY connected real gamepad has active stick/button movement right now, switch to it!
    for (const gp of pads) {
      if (this.isUsableGamepad(gp) && this.hasActiveInput(gp)) {
        return gp;
      }
    }
    // 2) Otherwise keep previously active usable gamepad
    if (this.activeGamepadIndex !== null) {
      const current = pads[this.activeGamepadIndex];
      if (this.isUsableGamepad(current)) {
        return current;
      }
    }
    // 3) Prefer a Stadia or standard-mapped gamepad over phantom HID devices
    for (const gp of pads) {
      if (this.isUsableGamepad(gp) && (isStadiaId(gp.id) || gp.mapping === 'standard')) {
        return gp;
      }
    }
    // 4) Fallback to any usable connected gamepad
    for (const gp of pads) {
      if (this.isUsableGamepad(gp)) {
        return gp;
      }
    }
    return null;
  }

  private isPressed(gp: Gamepad, index: number): boolean {
    const btn = gp.buttons[index];
    return Boolean(btn && (btn.pressed || btn.value > 0.5));
  }

  private formatDeviceName(rawId: string): string {
    if (isStadiaId(rawId)) return 'Google Stadia Controller';
    const cleaned = rawId.replace(/\s*\([^)]*Vendor:[^)]*\)/gi, '').trim();
    if (!cleaned) return 'Game Controller';
    return cleaned.length > 34 ? `${cleaned.slice(0, 31)}...` : cleaned;
  }

  private getNavigatorHid(): NavigatorHIDLike | null {
    if (typeof navigator === 'undefined') return null;
    const nav = navigator as unknown as { hid?: NavigatorHIDLike };
    return nav.hid && typeof nav.hid.requestDevice === 'function' ? nav.hid : null;
  }

  private resetEdges(): void {
    this.prevJump = false;
    this.prevBoost = false;
    this.prevPower = false;
    this.prevPause = false;
    this.prevPhoto = false;
    this.prevConfirm = false;
    this.prevBack = false;
    this.prevGarage = false;
    this.prevSettings = false;
    this.prevCoursePrev = false;
    this.prevCourseNext = false;
    this.navDirPrev = 'none';
  }
}
