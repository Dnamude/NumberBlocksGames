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

export type HapticPreset =
  | 'ramp'
  | 'landing'
  | 'bonk'
  | 'bounce'
  | 'drift-tier'
  | 'boost';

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

interface HIDConnectionEventLike extends Event {
  device?: HIDDeviceLike;
}

interface NavigatorHIDLike {
  getDevices(): Promise<HIDDeviceLike[]>;
  requestDevice(options: { filters: Array<{ vendorId?: number; productId?: number }> }): Promise<HIDDeviceLike[]>;
  addEventListener?(type: 'connect' | 'disconnect', listener: (ev: HIDConnectionEventLike) => void): void;
  removeEventListener?(type: 'connect' | 'disconnect', listener: (ev: HIDConnectionEventLike) => void): void;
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

interface PadSlotTracker {
  padIndex: number | null;
  hasReceivedInput: boolean;
  prevJump: boolean;
  prevBoost: boolean;
  prevPower: boolean;
  prevPause: boolean;
  prevPhoto: boolean;
  prevConfirm: boolean;
  prevBack: boolean;
  prevGarage: boolean;
  prevSettings: boolean;
  prevCoursePrev: boolean;
  prevCourseNext: boolean;
  navDirPrev: 'none' | 'left' | 'right' | 'up' | 'down';
  navNextRepeatAt: number;
  lastActionLabel: string;
  lastConnected: boolean;
  lastDeviceName: string;
  lastTransport: 'gamepad' | 'webhid' | 'none';
  lastMapping: string;
  lastSteer: number;
  lastSnapshot: GamepadSnapshot;
}

const STICK_DEADZONE = 0.16;
const NAV_DEADZONE = 0.52;
const NAV_REPEAT_INITIAL_MS = 340;
const NAV_REPEAT_MS = 145;
const STADIA_VID = 0x18d1;
const STADIA_PID = 0x9400;

function emptySnapshot(): GamepadSnapshot {
  return {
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
}

function createSlotTracker(): PadSlotTracker {
  return {
    padIndex: null,
    hasReceivedInput: false,
    prevJump: false,
    prevBoost: false,
    prevPower: false,
    prevPause: false,
    prevPhoto: false,
    prevConfirm: false,
    prevBack: false,
    prevGarage: false,
    prevSettings: false,
    prevCoursePrev: false,
    prevCourseNext: false,
    navDirPrev: 'none',
    navNextRepeatAt: 0,
    lastActionLabel: 'Ready',
    lastConnected: false,
    lastDeviceName: '',
    lastTransport: 'none',
    lastMapping: '',
    lastSteer: 0,
    lastSnapshot: emptySnapshot(),
  };
}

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
  private readonly p1: PadSlotTracker = createSlotTracker();
  private readonly p2: PadSlotTracker = createSlotTracker();
  private player2Enabled = false;
  private p2SnapshotFresh = false;
  private disposed = false;

  // Direct Chrome/Edge WebHID Google Stadia Controller fallback (0x18d1:0x9400)
  private hidDevice: HIDDeviceLike | null = null;
  private hidState: RawButtonState = emptyRawState();
  private hidLastPacketAt = 0;
  private hidRumbleTimer: number | null = null;
  private hidListenersAttached = false;

  private readonly onHidInputReportBound: (ev: HIDInputReportEventLike) => void;
  private readonly onHidConnectBound: (ev: HIDConnectionEventLike) => void;
  private readonly onHidDisconnectBound: (ev: HIDConnectionEventLike) => void;
  private readonly onGamepadConnectedBound: (ev: GamepadEvent) => void;
  private readonly onGamepadDisconnectedBound: (ev: GamepadEvent) => void;

  constructor() {
    this.onHidInputReportBound = (ev: HIDInputReportEventLike) => this.handleStadiaHidReport(ev);
    this.onHidConnectBound = (ev: HIDConnectionEventLike) => {
      if (this.disposed) return;
      const d = ev.device;
      if (d && d.vendorId === STADIA_VID && d.productId === STADIA_PID) {
        void this.attachHidDevice(d);
      }
    };
    this.onHidDisconnectBound = (ev: HIDConnectionEventLike) => {
      if (ev.device && ev.device === this.hidDevice) {
        this.detachHidDevice();
      }
    };

    this.onGamepadConnectedBound = (ev: GamepadEvent) => {
      if (!ev.gamepad || !this.isUsableGamepad(ev.gamepad)) return;
      const idx = ev.gamepad.index;
      // Explicit slot binding: never let a newly connected pad steal an already-bound P1 slot!
      if (this.p1.padIndex === null || this.p1.padIndex === idx) {
        this.p1.padIndex = idx;
        this.p1.lastActionLabel = 'Connected!';
      } else if (
        this.player2Enabled &&
        (this.p2.padIndex === null || this.p2.padIndex === idx) &&
        idx !== this.p1.padIndex
      ) {
        this.p2.padIndex = idx;
        this.p2.lastActionLabel = 'P2 Connected!';
      }
    };

    this.onGamepadDisconnectedBound = (ev: GamepadEvent) => {
      if (!ev.gamepad) return;
      const idx = ev.gamepad.index;
      if (this.p1.padIndex === idx) {
        this.p1.padIndex = null;
        this.p1.hasReceivedInput = false;
        this.resetSlotEdges(this.p1);
      }
      if (this.p2.padIndex === idx) {
        this.p2.padIndex = null;
        this.p2.hasReceivedInput = false;
        this.resetSlotEdges(this.p2);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('gamepadconnected', this.onGamepadConnectedBound);
      window.addEventListener('gamepaddisconnected', this.onGamepadDisconnectedBound);
      void this.autoReconnectAuthorizedStadiaHid();
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('gamepadconnected', this.onGamepadConnectedBound);
      window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnectedBound);
    }
    if (this.hidListenersAttached) {
      const hid = this.getNavigatorHid();
      try {
        hid?.removeEventListener?.('connect', this.onHidConnectBound);
        hid?.removeEventListener?.('disconnect', this.onHidDisconnectBound);
      } catch {
        // Ignore WebHID teardown errors
      }
      this.hidListenersAttached = false;
    }
    this.detachHidDevice();
  }

  public isWebHidSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean(this.getNavigatorHid());
  }

  public setPlayer2Enabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.player2Enabled === next) return;
    this.player2Enabled = next;
    this.p2SnapshotFresh = false;
    if (!next) {
      this.p2.padIndex = null;
      this.p2.hasReceivedInput = false;
      this.p2.lastConnected = false;
      this.p2.lastDeviceName = '';
      this.p2.lastTransport = 'none';
      this.p2.lastMapping = '';
      this.p2.lastSteer = 0;
      this.p2.lastSnapshot = emptySnapshot();
      this.resetSlotEdges(this.p2);
    }
  }

  public isPlayer2Enabled(): boolean {
    return this.player2Enabled;
  }

  public getBoundPadIndices(): { p1: number | null; p2: number | null } {
    return { p1: this.p1.padIndex, p2: this.p2.padIndex };
  }

  public getStatus(): GamepadStatusInfo {
    return {
      connected: this.p1.lastConnected,
      deviceName: this.p1.lastDeviceName,
      transport: this.p1.lastTransport,
      mapping: this.p1.lastMapping,
      steer: this.p1.lastSteer,
      lastActionLabel: this.p1.lastActionLabel,
      webHidSupported: this.isWebHidSupported(),
    };
  }

  public getPlayer2Status(): GamepadStatusInfo {
    return {
      connected: this.player2Enabled && this.p2.lastConnected,
      deviceName: this.player2Enabled ? this.p2.lastDeviceName : '',
      transport: this.player2Enabled ? this.p2.lastTransport : 'none',
      mapping: this.player2Enabled ? this.p2.lastMapping : '',
      steer: this.player2Enabled ? this.p2.lastSteer : 0,
      lastActionLabel: this.player2Enabled ? this.p2.lastActionLabel : '',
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
      this.p1.lastActionLabel = 'Stadia USB/HID Linked!';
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
    if (!hid || this.disposed) return;
    try {
      const existing = await hid.getDevices();
      if (this.disposed) return;
      const stadia = existing.find(
        (d) => d.vendorId === STADIA_VID && d.productId === STADIA_PID
      );
      if (stadia) {
        await this.attachHidDevice(stadia);
      }
      if (!this.disposed && !this.hidListenersAttached) {
        hid.addEventListener?.('connect', this.onHidConnectBound);
        hid.addEventListener?.('disconnect', this.onHidDisconnectBound);
        this.hidListenersAttached = true;
      }
    } catch {
      // Ignore silent WebHID auto-reconnect errors
    }
  }

  private async attachHidDevice(device: HIDDeviceLike): Promise<void> {
    if (this.disposed) return;
    if (this.hidDevice === device && device.opened) return;
    this.detachHidDevice();
    try {
      if (!device.opened) {
        await device.open();
      }
      if (this.disposed) return;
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

  private getConnectedPads(): (Gamepad | null)[] {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return [];
    }
    try {
      return Array.from(navigator.getGamepads());
    } catch {
      return [];
    }
  }

  /**
   * Reconciles connected gamepads to explicit P1 and P2 slots.
   * Once bound, P2 NEVER steals P1's slot, and P1 NEVER steals P2's slot.
   */
  private syncSlotBindings(pads: (Gamepad | null)[]): {
    p1Pad: Gamepad | null;
    p2Pad: Gamepad | null;
  } {
    // 1) Validate existing bindings (clear only if disconnected)
    let p1Pad: Gamepad | null =
      this.p1.padIndex !== null ? (pads[this.p1.padIndex] ?? null) : null;
    if (!this.isUsableGamepad(p1Pad)) {
      this.p1.padIndex = null;
      this.p1.hasReceivedInput = false;
      p1Pad = null;
    }

    let p2Pad: Gamepad | null =
      this.player2Enabled && this.p2.padIndex !== null
        ? (pads[this.p2.padIndex] ?? null)
        : null;
    if (!this.isUsableGamepad(p2Pad) || (p1Pad && p2Pad.index === p1Pad.index)) {
      this.p2.padIndex = null;
      this.p2.hasReceivedInput = false;
      p2Pad = null;
    }

    // 2) Bind P1 if currently unbound (excluding any pad already bound to P2)
    if (!p1Pad) {
      const candidate = this.findBestUnboundPad(pads, p2Pad ? p2Pad.index : null);
      if (candidate) {
        this.p1.padIndex = candidate.index;
        p1Pad = candidate;
      }
    } else if (!this.player2Enabled && !this.p1.hasReceivedInput) {
      // In 1P mode ONLY, if P1 was auto-bound to a quiet phantom HID device that has never sent input,
      // allow locking onto the first real pad the player actually presses.
      if (this.hasActiveInput(p1Pad)) {
        this.p1.hasReceivedInput = true;
      } else {
        for (const gp of pads) {
          if (
            this.isUsableGamepad(gp) &&
            gp.index !== p1Pad.index &&
            this.hasActiveInput(gp)
          ) {
            this.p1.padIndex = gp.index;
            this.p1.hasReceivedInput = true;
            p1Pad = gp;
            break;
          }
        }
      }
    } else if (this.hasActiveInput(p1Pad)) {
      this.p1.hasReceivedInput = true;
    }

    // 3) Bind P2 when 2P Co-Op is enabled (strictly distinct from P1!)
    if (this.player2Enabled && !p2Pad) {
      const excludeIdx = p1Pad ? p1Pad.index : null;
      const candidate = this.findBestUnboundPad(pads, excludeIdx);
      if (candidate) {
        this.p2.padIndex = candidate.index;
        p2Pad = candidate;
      }
    }

    if (p2Pad && this.hasActiveInput(p2Pad)) {
      this.p2.hasReceivedInput = true;
    }

    return { p1Pad, p2Pad };
  }

  private findBestUnboundPad(
    pads: (Gamepad | null)[],
    excludeIndex: number | null
  ): Gamepad | null {
    // 1) Any unbound usable pad currently sending input
    for (const gp of pads) {
      if (
        this.isUsableGamepad(gp) &&
        gp.index !== excludeIndex &&
        this.hasActiveInput(gp)
      ) {
        return gp;
      }
    }
    // 2) Prefer Stadia or standard-mapped controllers over phantom HID devices
    for (const gp of pads) {
      if (
        this.isUsableGamepad(gp) &&
        gp.index !== excludeIndex &&
        (isStadiaId(gp.id) || gp.mapping === 'standard')
      ) {
        return gp;
      }
    }
    // 3) Fallback to any usable connected pad
    for (const gp of pads) {
      if (this.isUsableGamepad(gp) && gp.index !== excludeIndex) {
        return gp;
      }
    }
    return null;
  }

  public poll(): GamepadSnapshot {
    const pads = this.getConnectedPads();
    const { p1Pad, p2Pad } = this.syncSlotBindings(pads);
    const hidReady = Boolean(this.hidDevice && this.hidDevice.opened);

    const p1Snap = this.pollSlot(this.p1, p1Pad, hidReady);
    if (this.player2Enabled) {
      this.pollSlot(this.p2, p2Pad, false);
      this.p2SnapshotFresh = true;
    } else {
      this.p2SnapshotFresh = false;
    }
    return p1Snap;
  }

  /**
   * Returns Player 2's live gamepad snapshot (explicitly bound to a second distinct
   * controller when `setPlayer2Enabled(true)` is active). Reuses the frame snapshot
   * if `poll()` already sampled P2 this frame so edge-triggered presses are never lost.
   */
  public getPlayer2State(): GamepadSnapshot {
    if (!this.player2Enabled) {
      return emptySnapshot();
    }
    if (this.p2SnapshotFresh) {
      this.p2SnapshotFresh = false;
      return { ...this.p2.lastSnapshot };
    }
    const pads = this.getConnectedPads();
    const { p2Pad } = this.syncSlotBindings(pads);
    return this.pollSlot(this.p2, p2Pad, false);
  }

  private pollSlot(
    slot: PadSlotTracker,
    gp: Gamepad | null,
    allowWebHid: boolean
  ): GamepadSnapshot {
    if (!gp && !allowWebHid) {
      this.resetSlotEdges(slot);
      slot.lastConnected = false;
      slot.lastDeviceName = '';
      slot.lastTransport = 'none';
      slot.lastMapping = '';
      slot.lastSteer = 0;
      slot.lastSnapshot = emptySnapshot();
      return slot.lastSnapshot;
    }

    let raw: RawButtonState;
    let deviceName = '';
    let transport: 'gamepad' | 'webhid' = 'gamepad';
    let mapping = '';

    if (gp) {
      slot.padIndex = gp.index;
      raw = this.readGamepadRaw(gp);
      deviceName = this.formatDeviceName(gp.id);
      mapping = gp.mapping || 'raw-hid';
      transport = 'gamepad';

      // If WebHID Stadia is ALSO open for P1, merge its extra Capture/Assistant buttons + HID input
      if (allowWebHid) {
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

    // Gameplay mappings (Stadia, Xbox, PlayStation, Switch Pro)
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

    const jumpPressed = jumpDown && !slot.prevJump;
    const boostPressed = boostDown && !slot.prevBoost;
    const powerPressed = powerDown && !slot.prevPower;
    const pausePressed = pauseDown && !slot.prevPause;
    const photoPressed = photoDown && !slot.prevPhoto;
    const confirmPressed = confirmDown && !slot.prevConfirm;
    const backPressed = backDown && !slot.prevBack;
    const garagePressed = garageDown && !slot.prevGarage;
    const settingsPressed = settingsDown && !slot.prevSettings;
    const prevCoursePressed = prevCourseDown && !slot.prevCoursePrev;
    const nextCoursePressed = nextCourseDown && !slot.prevCourseNext;

    slot.prevJump = jumpDown;
    slot.prevBoost = boostDown;
    slot.prevPower = powerDown;
    slot.prevPause = pauseDown;
    slot.prevPhoto = photoDown;
    slot.prevConfirm = confirmDown;
    slot.prevBack = backDown;
    slot.prevGarage = garageDown;
    slot.prevSettings = settingsDown;
    slot.prevCoursePrev = prevCourseDown;
    slot.prevCourseNext = nextCourseDown;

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

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let navLeft = false;
    let navRight = false;
    let navUp = false;
    let navDown = false;
    if (curNav !== 'none') {
      const fireNav = curNav !== slot.navDirPrev || nowMs >= slot.navNextRepeatAt;
      if (fireNav) {
        navLeft = curNav === 'left';
        navRight = curNav === 'right';
        navUp = curNav === 'up';
        navDown = curNav === 'down';
        slot.navNextRepeatAt =
          nowMs + (curNav !== slot.navDirPrev ? NAV_REPEAT_INITIAL_MS : NAV_REPEAT_MS);
      }
    }
    slot.navDirPrev = curNav;

    // Update live tester readout label for Settings UI
    if (jumpPressed) slot.lastActionLabel = 'A (Jump / OK)';
    else if (backPressed) slot.lastActionLabel = 'B (Drift / Back)';
    else if (boostPressed) slot.lastActionLabel = 'X (Boost)';
    else if (garagePressed) slot.lastActionLabel = 'Y (Power / Garage)';
    else if (raw.r1 || raw.r2) slot.lastActionLabel = 'R1 / R2 (Drift)';
    else if (raw.l1 || raw.l2) slot.lastActionLabel = 'L1 / L2 (Power)';
    else if (pausePressed) slot.lastActionLabel = 'Menu / Start';
    else if (photoPressed) slot.lastActionLabel = 'Options / Capture';
    else if (raw.dpadLeft) slot.lastActionLabel = 'D-Pad Left';
    else if (raw.dpadRight) slot.lastActionLabel = 'D-Pad Right';
    else if (Math.abs(steerAnalog) > 0.25) {
      slot.lastActionLabel = steerAnalog < 0 ? 'Stick Left' : 'Stick Right';
    }

    slot.lastConnected = true;
    slot.lastDeviceName = deviceName;
    slot.lastTransport = transport;
    slot.lastMapping = mapping;
    slot.lastSteer = steerAnalog;

    const snap: GamepadSnapshot = {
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
      lastActionLabel: slot.lastActionLabel,
    };
    slot.lastSnapshot = snap;
    return snap;
  }

  /**
   * Triggers tactile feedback on the specified player's controller, falling back to
   * `navigator.vibrate(...)` on mobile/Android when no rumble-capable gamepad is active.
   *
   * Supports both:
   * - `rumble(intensity, durationMs?, playerSlot?)` (new unified haptic API)
   * - `rumble(strong, weak, durationMs?, playerSlot?)` (backwards-compatible dual-motor API)
   */
  public rumble(intensity: number, durationMs?: number, playerSlot?: 1 | 2): void;
  public rumble(strong: number, weak: number, durationMs?: number, playerSlot?: 1 | 2): void;
  public rumble(a: number, b?: number, c?: number, d?: 1 | 2): void {
    let strong = a;
    let weak = a * 0.75;
    let durationMs = 140;
    let playerSlot: 1 | 2 = 1;

    if (d !== undefined) {
      // 4-arg form: (strong, weak, durationMs, playerSlot)
      strong = a;
      weak = b ?? a * 0.75;
      durationMs = c ?? 140;
      playerSlot = d === 2 ? 2 : 1;
    } else if (b !== undefined && b > 1.0) {
      // (intensity, durationMs, playerSlot?)
      strong = a;
      weak = a * 0.75;
      durationMs = b;
      playerSlot = c === 2 ? 2 : 1;
    } else if (b !== undefined) {
      // (strong, weak, durationMs?) or (strong, weak, playerSlot)
      strong = a;
      weak = b;
      if (c !== undefined) {
        if (c === 1 || c === 2) {
          playerSlot = c;
        } else {
          durationMs = c;
        }
      }
    }

    const clampedStrong = Math.max(0, Math.min(1, Number.isFinite(strong) ? strong : 0));
    const clampedWeak = Math.max(0, Math.min(1, Number.isFinite(weak) ? weak : 0));
    const safeDuration = Math.max(20, Math.min(2000, Math.round(Number.isFinite(durationMs) ? durationMs : 140)));

    let rumbledPad = false;

    // 1) Native WebHID Stadia rumble output report (0x05) for Player 1
    if (playerSlot === 1 && this.hidDevice && this.hidDevice.opened) {
      const low = Math.round(clampedStrong * 0xffff);
      const high = Math.round(clampedWeak * 0xffff);
      const packet = new Uint8Array([low & 0xff, (low >> 8) & 0xff, high & 0xff, (high >> 8) & 0xff]);
      try {
        void this.hidDevice.sendReport(0x05, packet).catch(() => undefined);
        rumbledPad = true;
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

    // 2) Standard Gamepad API dual-rumble targeted STRICTLY to playerSlot
    const pads = this.getConnectedPads();
    const targetSlot = playerSlot === 2 ? this.p2 : this.p1;
    let gp: Gamepad | null =
      targetSlot.padIndex !== null ? (pads[targetSlot.padIndex] ?? null) : null;
    if (!this.isUsableGamepad(gp) && playerSlot === 1) {
      const { p1Pad } = this.syncSlotBindings(pads);
      gp = p1Pad;
    }

    if (gp) {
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

        if (actuator && typeof actuator.playEffect === 'function') {
          const result = actuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: safeDuration,
            weakMagnitude: clampedWeak,
            strongMagnitude: clampedStrong,
          });
          rumbledPad = true;
          if (result && typeof (result as Promise<string>).catch === 'function') {
            void (result as Promise<string>).catch(() => undefined);
          }
        }
      } catch {
        // Ignore browsers/controllers without dual-rumble support
      }
    }

    // 3) Android / mobile vibration fallback when no rumble-capable gamepad is active
    if (
      !rumbledPad &&
      playerSlot === 1 &&
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      const peakIntensity = Math.max(clampedStrong, clampedWeak);
      if (peakIntensity > 0.05) {
        const vibMs = Math.max(15, Math.min(350, Math.round(safeDuration * Math.max(0.35, peakIntensity))));
        try {
          navigator.vibrate(vibMs);
        } catch {
          // Ignore unsupported vibrate restrictions
        }
      }
    }
  }

  public playHapticPreset(preset: HapticPreset, playerSlot: 1 | 2 = 1): void {
    switch (preset) {
      case 'ramp':
        this.rumble(0.35, 0.55, 110, playerSlot);
        break;
      case 'landing':
        this.rumble(0.65, 0.35, 145, playerSlot);
        break;
      case 'bonk':
        this.rumble(0.55, 0.45, 130, playerSlot);
        break;
      case 'bounce':
        this.rumble(0.4, 0.6, 120, playerSlot);
        break;
      case 'drift-tier':
        this.rumble(0.3, 0.45, 85, playerSlot);
        break;
      case 'boost':
        this.rumble(0.55, 0.45, 175, playerSlot);
        break;
    }
  }

  private readGamepadRaw(gp: Gamepad): RawButtonState {
    const isStandard = gp.mapping === 'standard';
    const isStadiaRaw = !isStandard && isStadiaId(gp.id);

    const steerX = gp.axes[0] ?? 0;
    const stickY = gp.axes[1] ?? 0;
    const rightX = gp.axes[2] ?? 0;
    const rightY = gp.axes[3] ?? 0;

    // D-pad: standard buttons[12..15] OR raw HID 8-way hat axis (axes[9] on Chrome/Firefox/macOS)
    let dpadUp = this.isPressed(gp, 12);
    let dpadDown = this.isPressed(gp, 13);
    let dpadLeft = this.isPressed(gp, 14);
    let dpadRight = this.isPressed(gp, 15);

    if (!isStandard) {
      if (gp.axes.length >= 10) {
        const hatVal = gp.axes[9];
        if (Number.isFinite(hatVal) && Math.abs(hatVal) > 0.05 && Math.abs(hatVal) <= 1.05) {
          if (hatVal < -0.58 || hatVal > 0.85) dpadUp = true;
          if (hatVal > -0.85 && hatVal < -0.05) dpadRight = true;
          if (hatVal > -0.28 && hatVal < 0.58) dpadDown = true;
          if (hatVal > 0.28 && hatVal <= 1.05) dpadLeft = true;
        }
      } else if (gp.axes.length >= 8) {
        if ((gp.axes[6] ?? 0) < -0.5) dpadLeft = true;
        if ((gp.axes[6] ?? 0) > 0.5) dpadRight = true;
        if ((gp.axes[7] ?? 0) < -0.5) dpadUp = true;
        if ((gp.axes[7] ?? 0) > 0.5) dpadDown = true;
      }
    }

    if (isStadiaRaw) {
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

  private resetSlotEdges(slot: PadSlotTracker): void {
    slot.prevJump = false;
    slot.prevBoost = false;
    slot.prevPower = false;
    slot.prevPause = false;
    slot.prevPhoto = false;
    slot.prevConfirm = false;
    slot.prevBack = false;
    slot.prevGarage = false;
    slot.prevSettings = false;
    slot.prevCoursePrev = false;
    slot.prevCourseNext = false;
    slot.navDirPrev = 'none';
  }
}
