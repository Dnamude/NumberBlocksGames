import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { KartSuspensionTelemetry } from '../types/game';
import { RallyTrack, TrackSample } from './TrackBuilder';

// Interaction groups (16-bit membership << 16 | 16-bit filter mask)
const GROUP_TRACK = 0x0001;
const GROUP_KART = 0x0002;
const GROUP_DEBRIS = 0x0004;
const GROUP_GUARDRAIL = 0x0008;
const GROUP_RAMP = 0x0010;

function packGroups(membership: number, mask: number): number {
  return ((membership & 0xffff) << 16) | (mask & 0xffff);
}

const TRACK_GROUPS = packGroups(GROUP_TRACK, GROUP_KART | GROUP_DEBRIS);
const GUARDRAIL_GROUPS = packGroups(GROUP_GUARDRAIL, GROUP_KART | GROUP_DEBRIS);
// Ramps are hit by wheel suspension rays and debris, never solid side-wall slammed by kart chassis
const RAMP_GROUPS = packGroups(GROUP_RAMP, GROUP_KART | GROUP_DEBRIS);
const KART_GROUPS = packGroups(GROUP_KART, GROUP_TRACK | GROUP_GUARDRAIL | GROUP_KART);
const DEBRIS_GROUPS = packGroups(
  GROUP_DEBRIS,
  GROUP_TRACK | GROUP_GUARDRAIL | GROUP_RAMP | GROUP_DEBRIS
);
const WHEEL_RAYCAST_GROUPS = packGroups(GROUP_KART, GROUP_TRACK | GROUP_RAMP);

const FIXED_DT = 1 / 60;
const MAX_SUBSTEPS = 3;
const MAX_DEBRIS_COUNT = 24;

// Chassis & 4-wheel raycast suspension constants
const WHEEL_CONN_Y = 0.12;
const WHEEL_REST_LENGTH = 0.38;
const WHEEL_MAX_TRAVEL = 0.24;
const WHEEL_RADIUS = 0.36;
const REST_RIDE_HEIGHT = 0.46; // (0.22 static suspLen + 0.36 radius - 0.12 connY)
const MAX_PITCH_ROLL_RAD = THREE.MathUtils.degToRad(22);

// AAA Hop-Drift & Jump Feel constants
const LAUNCH_GRACE_SEC = 0.12; // 120ms post-launch ground-contact grace (fixes B8!)
const DRIFT_HOP_DURATION_SEC = 0.09; // 90ms committed drift entry hop
const DRIFT_HOP_VELOCITY = 4.4;
const DRIFT_LOCK_STEER_THRESHOLD = 0.2;
const DRIFT_YAW_MIN_RAD = THREE.MathUtils.degToRad(18);
const DRIFT_YAW_MAX_RAD = THREE.MathUtils.degToRad(32);
const COYOTE_TIME_SEC = 0.10; // 100ms coyote window after leaving ground
const JUMP_BUFFER_SEC = 0.12; // 120ms jump input buffer before touchdown

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function createScratchTrackSample(): TrackSample {
  return {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(0, 0, 1),
    right: new THREE.Vector3(-1, 0, 0),
    up: new THREE.Vector3(0, 1, 0),
    width: 22,
    dipHeight: 0,
  };
}

export interface KartDriveCommand {
  targetSpeed: number;
  desiredLaneX: number | null;
  steerInput: number; // -1 = left, +1 = right
  isDrifting: boolean;
  isInMud: boolean;
  isJumping: boolean;
  jumpImpulse?: number;
  /** Optional continuous drift button state for committed 90ms hop-drift entry */
  driftPressed?: boolean;
  /** Optional continuous jump-hold flag for variable jump height */
  jumpHeld?: boolean;
  /** Optional edge-triggered jump press for 120ms input buffering */
  jumpJustPressed?: boolean;
  /** Optional drift charge rate multiplier (e.g. character abilities 8/12/19) */
  driftChargeMult?: number;
  trackSample: TrackSample;
  lockToGrid: boolean;
  gridS?: number;
}

export interface KartDriftState {
  isDrifting: boolean;
  isHopping: boolean;
  direction: -1 | 0 | 1;
  charge: number;
  tier: 0 | 1 | 2 | 3;
  releasedTier: 0 | 1 | 2 | 3;
}

export interface KartPhysicsPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  velocity: THREE.Vector3;
  s: number;
  laneX: number;
  forwardSpeed: number;
  groundClearance: number;
  isGrounded: boolean;
  justLanded: boolean;
  lastLandingSpeed?: number;
  telemetry: KartSuspensionTelemetry;
}

export interface ActiveDebrisPose {
  mesh: THREE.Group;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: number;
  remainingLife: number;
}

export interface PhysicsStepResult {
  kartCollisions: Array<[string, string]>;
}

interface KartEntity {
  id: string;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  controller: RAPIER.DynamicRayCastVehicleController;
  prevPos: THREE.Vector3;
  currPos: THREE.Vector3;
  interpPos: THREE.Vector3;
  prevQuat: THREE.Quaternion;
  currQuat: THREE.Quaternion;
  interpQuat: THREE.Quaternion;
  lastCommand: KartDriveCommand | null;
  smoothedWheelReach: number;
  wasGrounded: boolean;
  /** Latched across physics substeps until consumed by getKartPose() or consumeLanding() */
  justLanded: boolean;
  lastLandingSpeed: number;
  peakFallSpeed: number;
  /** 120ms post-launch ground-contact grace so ramps/jumps don't wipe airborne state */
  launchGraceTimer: number;
  bumpGraceTimer: number;
  lastControlS: number;
  // Committed Hop-Drift state
  wasDriftPressed: boolean;
  driftHopTimer: number;
  pendingDriftDir: -1 | 0 | 1;
  committedDriftDir: -1 | 0 | 1;
  driftCharge: number;
  driftTier: 0 | 1 | 2 | 3;
  releasedDriftTier: 0 | 1 | 2 | 3;
  // Coyote time + jump input buffer + variable jump height state
  coyoteTimer: number;
  jumpBufferTimer: number;
  bufferedJumpImpulse: number;
  wasJumpPressed: boolean;
  jumpRising: boolean;
  /** Persistent mutable telemetry object updated in-place every substep (zero GC!) */
  telemetry: KartSuspensionTelemetry;
}

interface DebrisEntity {
  body: RAPIER.RigidBody;
  mesh: THREE.Group;
  prevPos: THREE.Vector3;
  currPos: THREE.Vector3;
  interpPos: THREE.Vector3;
  prevQuat: THREE.Quaternion;
  currQuat: THREE.Quaternion;
  interpQuat: THREE.Quaternion;
  life: number;
  maxLife: number;
}

export class VehiclePhysicsWorld {
  private static initPromise: Promise<void> | null = null;
  private static initialized = false;

  private world: RAPIER.World | null = null;
  private eventQueue: RAPIER.EventQueue | null = null;
  private trackBody: RAPIER.RigidBody | null = null;

  private karts: Map<string, KartEntity> = new Map();
  private colliderHandleToKartId: Map<number, string> = new Map();
  private debrisList: DebrisEntity[] = [];
  private expiredDebrisMeshes: THREE.Group[] = [];

  private accumulator = 0;
  private interpAlpha = 1;

  // Scratch vectors/quaternions for zero-GC step & pose queries
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpLeft = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpFwd = new THREE.Vector3();
  private readonly tmpDesiredUp = new THREE.Vector3();
  private readonly tmpDesiredFwd = new THREE.Vector3();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpQuatA = new THREE.Quaternion();
  private readonly tmpQuatB = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpPrevSample: TrackSample = createScratchTrackSample();
  private readonly tmpCurrSample: TrackSample = createScratchTrackSample();
  private readonly tmpProjResult = { s: 0, laneX: 0 };
  private readonly stepCollisions: Array<[string, string]> = [];
  private readonly stepSeenPairs = new Set<string>();
  private readonly stepResult: PhysicsStepResult = { kartCollisions: this.stepCollisions };
  private readonly tmpFrame = {
    flatFwdX: 0,
    flatFwdZ: 1,
    flatRightX: -1,
    flatRightZ: 0,
    cosBank: 1,
    tanXZ: 1,
  };

  private fillHorizontalFrame(smp: TrackSample) {
    const tanXZ = Math.hypot(smp.tangent.x, smp.tangent.z);
    const flatFwdX = tanXZ > 1e-5 ? smp.tangent.x / tanXZ : 0;
    const flatFwdZ = tanXZ > 1e-5 ? smp.tangent.z / tanXZ : 1;
    // Right-handed: tangent (+Z) x WORLD_UP (+Y) = (-tanZ, 0, tanX)
    const flatRightX = -flatFwdZ;
    const flatRightZ = flatFwdX;
    const cosBank = Math.max(0.5, smp.right.x * flatRightX + smp.right.z * flatRightZ);
    this.tmpFrame.flatFwdX = flatFwdX;
    this.tmpFrame.flatFwdZ = flatFwdZ;
    this.tmpFrame.flatRightX = flatRightX;
    this.tmpFrame.flatRightZ = flatRightZ;
    this.tmpFrame.cosBank = cosBank;
    this.tmpFrame.tanXZ = tanXZ;
    return this.tmpFrame;
  }

  public static ensureInitialized(): Promise<void> {
    if (this.initialized) {
      return Promise.resolve();
    }
    if (!this.initPromise) {
      this.initPromise = RAPIER.init()
        .then(() => {
          this.initialized = true;
        })
        .catch((err) => {
          console.warn(
            '[VehiclePhysicsWorld] Rapier3D WASM initialization failed; using kinematic fallback.',
            err
          );
          this.initialized = false;
        });
    }
    return this.initPromise;
  }

  public static isReady(): boolean {
    return this.initialized;
  }

  public resetForTrack(track: RallyTrack): void {
    this.dispose();
    if (!VehiclePhysicsWorld.isReady()) {
      return;
    }

    this.world = new RAPIER.World({ x: 0, y: -24.0, z: 0 });
    this.world.timestep = FIXED_DT;
    this.world.numSolverIterations = 4;
    this.eventQueue = new RAPIER.EventQueue(true);
    this.accumulator = 0;
    this.interpAlpha = 1;

    this.buildStaticTrackColliders(track);
  }

  public dispose(): void {
    for (const d of this.debrisList) {
      this.expiredDebrisMeshes.push(d.mesh);
    }
    this.debrisList.length = 0;

    if (this.world) {
      for (const kart of this.karts.values()) {
        try {
          this.world.removeVehicleController(kart.controller);
        } catch {
          // Ignore if world is already torn down
        }
      }
    }
    this.karts.clear();
    this.colliderHandleToKartId.clear();
    this.trackBody = null;

    if (this.eventQueue) {
      try {
        this.eventQueue.free();
      } catch {
        // Ignore double-free guard
      }
      this.eventQueue = null;
    }

    if (this.world) {
      try {
        this.world.free();
      } catch {
        // Ignore double-free guard
      }
      this.world = null;
    }
  }

  private buildStaticTrackColliders(track: RallyTrack): void {
    if (!this.world) return;

    const fixedDesc = RAPIER.RigidBodyDesc.fixed();
    this.trackBody = this.world.createRigidBody(fixedDesc);

    // Sample track centerline every 2.0m from s = -10 to track.length + 140
    // Note: track.sampleAt clamps at track.length + 50, so extrapolate smoothly past +50
    const step = 2.0;
    const minS = -10;
    const clampEndS = track.length + 50;
    const totalEndS = track.length + 140;
    const samples: TrackSample[] = [];

    for (let s = minS; s <= clampEndS; s += step) {
      samples.push(track.sampleAt(s));
    }
    const lastSample = track.sampleAt(clampEndS);
    for (let s = clampEndS + step; s <= totalEndS; s += step) {
      const dist = s - clampEndS;
      samples.push({
        position: lastSample.position.clone().addScaledVector(lastSample.tangent, dist),
        tangent: lastSample.tangent.clone(),
        right: lastSample.right.clone(),
        up: lastSample.up.clone(),
        width: lastSample.width,
        dipHeight: lastSample.dipHeight,
      });
    }

    const sliceCount = samples.length;
    const hw = track.roadHalfWidth;
    const roadOffsets = [
      { lat: -hw - 1.4, lift: 0.06 },
      { lat: -hw + 0.15, lift: 0.0 },
      { lat: hw - 0.15, lift: 0.0 },
      { lat: hw + 1.4, lift: 0.06 },
    ];

    const roadVerts = new Float32Array(sliceCount * 4 * 3);
    const roadIndices = new Uint32Array((sliceCount - 1) * 3 * 2 * 3);
    const p = new THREE.Vector3();

    for (let i = 0; i < sliceCount; i++) {
      const smp = samples[i];
      for (let c = 0; c < 4; c++) {
        p.copy(smp.position)
          .addScaledVector(smp.right, roadOffsets[c].lat)
          .addScaledVector(smp.up, roadOffsets[c].lift);
        const vIdx = (i * 4 + c) * 3;
        roadVerts[vIdx] = p.x;
        roadVerts[vIdx + 1] = p.y;
        roadVerts[vIdx + 2] = p.z;
      }
    }

    let idxPtr = 0;
    for (let i = 0; i < sliceCount - 1; i++) {
      for (let c = 0; c < 3; c++) {
        const a = i * 4 + c;
        const b = i * 4 + c + 1;
        const cVert = (i + 1) * 4 + c;
        const dVert = (i + 1) * 4 + c + 1;
        roadIndices[idxPtr++] = a;
        roadIndices[idxPtr++] = b;
        roadIndices[idxPtr++] = cVert;
        roadIndices[idxPtr++] = b;
        roadIndices[idxPtr++] = dVert;
        roadIndices[idxPtr++] = cVert;
      }
    }

    const roadDesc = RAPIER.ColliderDesc.trimesh(roadVerts, roadIndices)
      .setCollisionGroups(TRACK_GROUPS)
      .setFriction(0.95)
      .setRestitution(0.04);
    this.world.createCollider(roadDesc, this.trackBody);

    // Outward-angled (20 deg) smooth toddler-safe guardrail walls along +-(roadHalfWidth - 0.35)
    const wallHeight = 3.6;
    const tiltRad = THREE.MathUtils.degToRad(20);
    const wallSin = Math.sin(tiltRad);
    const wallCos = Math.cos(tiltRad);
    const baseInset = hw - 0.35;

    for (const side of [-1, 1] as const) {
      const wallVerts = new Float32Array(sliceCount * 2 * 3);
      const wallIndices = new Uint32Array((sliceCount - 1) * 2 * 3);
      const pBot = new THREE.Vector3();
      const pTop = new THREE.Vector3();

      for (let i = 0; i < sliceCount; i++) {
        const smp = samples[i];
        pBot
          .copy(smp.position)
          .addScaledVector(smp.right, side * baseInset)
          .addScaledVector(smp.up, -0.35);
        pTop
          .copy(smp.position)
          .addScaledVector(smp.right, side * (baseInset + wallSin * wallHeight))
          .addScaledVector(smp.up, wallCos * wallHeight - 0.35);

        const baseV = i * 2 * 3;
        wallVerts[baseV] = pBot.x;
        wallVerts[baseV + 1] = pBot.y;
        wallVerts[baseV + 2] = pBot.z;
        wallVerts[baseV + 3] = pTop.x;
        wallVerts[baseV + 4] = pTop.y;
        wallVerts[baseV + 5] = pTop.z;
      }

      let wPtr = 0;
      for (let i = 0; i < sliceCount - 1; i++) {
        const a = i * 2;
        const b = i * 2 + 1;
        const cVert = (i + 1) * 2;
        const dVert = (i + 1) * 2 + 1;
        if (side === -1) {
          wallIndices[wPtr++] = a;
          wallIndices[wPtr++] = b;
          wallIndices[wPtr++] = cVert;
          wallIndices[wPtr++] = b;
          wallIndices[wPtr++] = dVert;
          wallIndices[wPtr++] = cVert;
        } else {
          wallIndices[wPtr++] = a;
          wallIndices[wPtr++] = cVert;
          wallIndices[wPtr++] = b;
          wallIndices[wPtr++] = b;
          wallIndices[wPtr++] = cVert;
          wallIndices[wPtr++] = dVert;
        }
      }

      const wallDesc = RAPIER.ColliderDesc.trimesh(wallVerts, wallIndices)
        .setCollisionGroups(GUARDRAIL_GROUPS)
        .setFriction(0.02)
        .setRestitution(0.15);
      this.world.createCollider(wallDesc, this.trackBody);
    }

    // Static Ramp Wedge colliders (GROUP_RAMP: wheels roll up smoothly, chassis never clips side-walls)
    const rampHalfW = 2.68;
    const rampEntryZ = -3.15;
    const rampExitZ = 2.75;
    const rampHeight = 1.32;
    const rampVertsLocal = [
      [-rampHalfW, -0.06, rampEntryZ],
      [rampHalfW, -0.06, rampEntryZ],
      [-rampHalfW, -0.06, rampExitZ],
      [rampHalfW, -0.06, rampExitZ],
      [-rampHalfW, rampHeight, rampExitZ],
      [rampHalfW, rampHeight, rampExitZ],
    ];
    const basis = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const left = new THREE.Vector3();
    const center = new THREE.Vector3();
    const vLocal = new THREE.Vector3();

    for (const feature of track.features) {
      if (feature.type !== 'ramp') continue;
      const smp = track.sampleAt(feature.z);
      center.copy(smp.position).addScaledVector(smp.right, feature.laneX * track.roadHalfWidth);
      left.copy(smp.right).negate();
      basis.makeBasis(left, smp.up, smp.tangent);
      q.setFromRotationMatrix(basis);

      const hullVerts = new Float32Array(rampVertsLocal.length * 3);
      for (let k = 0; k < rampVertsLocal.length; k++) {
        vLocal.set(rampVertsLocal[k][0], rampVertsLocal[k][1], rampVertsLocal[k][2]);
        vLocal.applyQuaternion(q).add(center);
        hullVerts[k * 3] = vLocal.x;
        hullVerts[k * 3 + 1] = vLocal.y;
        hullVerts[k * 3 + 2] = vLocal.z;
      }

      const rampDesc = RAPIER.ColliderDesc.convexHull(hullVerts);
      if (rampDesc) {
        rampDesc
          .setCollisionGroups(RAMP_GROUPS)
          .setFriction(0.65)
          .setRestitution(0.0);
        this.world.createCollider(rampDesc, this.trackBody);
      }
    }
  }

  public addKart(id: string, s: number, laneX: number, track: RallyTrack): void {
    if (!this.world) return;
    this.removeKart(id);

    const sample = track.sampleAt(s);
    const spawnPos = sample.position
      .clone()
      .addScaledVector(sample.right, laneX)
      .addScaledVector(sample.up, REST_RIDE_HEIGHT);

    const left = sample.right.clone().negate();
    this.tmpMat4.makeBasis(left, sample.up, sample.tangent);
    const spawnQuat = new THREE.Quaternion().setFromRotationMatrix(this.tmpMat4);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawnPos.x, spawnPos.y, spawnPos.z)
      .setRotation({ x: spawnQuat.x, y: spawnQuat.y, z: spawnQuat.z, w: spawnQuat.w })
      .setLinearDamping(0.45)
      .setAngularDamping(4.2)
      .setCcdEnabled(true)
      .setCanSleep(false);

    const body = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.roundCuboid(0.85, 0.26, 1.28, 0.14)
      .setTranslation(0, 0.2, 0)
      .setMass(380)
      .setFriction(0.12)
      .setRestitution(0.28)
      .setCollisionGroups(KART_GROUPS)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    const collider = this.world.createCollider(colliderDesc, body);

    const controller = this.world.createVehicleController(body);
    controller.indexUpAxis = 1;
    controller.setIndexForwardAxis = 2;

    const dir = { x: 0, y: -1, z: 0 };
    const axle = { x: -1, y: 0, z: 0 };
    const wheelOffsets = [
      { x: 0.78, y: WHEEL_CONN_Y, z: 0.98 }, // FL
      { x: -0.78, y: WHEEL_CONN_Y, z: 0.98 }, // FR
      { x: 0.78, y: WHEEL_CONN_Y, z: -0.98 }, // RL
      { x: -0.78, y: WHEEL_CONN_Y, z: -0.98 }, // RR
    ];

    for (let i = 0; i < 4; i++) {
      controller.addWheel(wheelOffsets[i], dir, axle, WHEEL_REST_LENGTH, WHEEL_RADIUS);
      controller.setWheelMaxSuspensionTravel(i, WHEEL_MAX_TRAVEL);
      controller.setWheelSuspensionStiffness(i, 38.0);
      controller.setWheelSuspensionCompression(i, 4.6);
      controller.setWheelSuspensionRelaxation(i, 5.4);
      controller.setWheelMaxSuspensionForce(i, 4500);
      controller.setWheelSideFrictionStiffness(i, 1.35);
      controller.setWheelFrictionSlip(i, 2.6);
    }

    const entity: KartEntity = {
      id,
      body,
      collider,
      controller,
      prevPos: spawnPos.clone(),
      currPos: spawnPos.clone(),
      interpPos: spawnPos.clone(),
      prevQuat: spawnQuat.clone(),
      currQuat: spawnQuat.clone(),
      interpQuat: spawnQuat.clone(),
      lastCommand: null,
      smoothedWheelReach: REST_RIDE_HEIGHT,
      wasGrounded: true,
      justLanded: false,
      lastLandingSpeed: 0,
      peakFallSpeed: 0,
      launchGraceTimer: 0,
      bumpGraceTimer: 0,
      lastControlS: s,
      wasDriftPressed: false,
      driftHopTimer: 0,
      pendingDriftDir: 0,
      committedDriftDir: 0,
      driftCharge: 0,
      driftTier: 0,
      releasedDriftTier: 0,
      coyoteTimer: COYOTE_TIME_SEC,
      jumpBufferTimer: 0,
      bufferedJumpImpulse: 11.5,
      wasJumpPressed: false,
      jumpRising: false,
      telemetry: {
        chassisPitch: 0,
        chassisRoll: 0,
        wheelCompressions: [0.5, 0.5, 0.5, 0.5],
        lateralSlip: 0,
        groundClearance: 0,
        isPhysicsDriven: true,
      },
    };

    this.karts.set(id, entity);
    this.colliderHandleToKartId.set(collider.handle, id);
  }

  public removeKart(id: string): void {
    const kart = this.karts.get(id);
    if (!kart) return;
    this.colliderHandleToKartId.delete(kart.collider.handle);
    if (this.world) {
      try {
        this.world.removeVehicleController(kart.controller);
      } catch {
        // Ignore if already freed
      }
      try {
        this.world.removeRigidBody(kart.body);
      } catch {
        // Ignore if already freed
      }
    }
    this.karts.delete(id);
  }

  public teleportKart(
    id: string,
    s: number,
    laneX: number,
    track: RallyTrack,
    yOffset = 0
  ): void {
    const kart = this.karts.get(id);
    if (!kart) return;

    const sample = track.sampleAtInto(s, this.tmpCurrSample);
    const pos = this.tmpVecA
      .copy(sample.position)
      .addScaledVector(sample.right, laneX)
      .addScaledVector(sample.up, REST_RIDE_HEIGHT + yOffset);

    this.tmpLeft.copy(sample.right).negate();
    this.tmpMat4.makeBasis(this.tmpLeft, sample.up, sample.tangent);
    this.tmpQuatA.setFromRotationMatrix(this.tmpMat4);

    kart.body.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
    kart.body.setRotation(
      {
        x: this.tmpQuatA.x,
        y: this.tmpQuatA.y,
        z: this.tmpQuatA.z,
        w: this.tmpQuatA.w,
      },
      true
    );
    const currVel = kart.body.linvel();
    const keepSpeed = Math.max(0, this.tmpVecB.set(currVel.x, currVel.y, currVel.z).dot(sample.tangent));
    kart.body.setLinvel(
      {
        x: sample.tangent.x * keepSpeed,
        y: 0,
        z: sample.tangent.z * keepSpeed,
      },
      true
    );
    kart.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

    kart.lastControlS = s;
    kart.launchGraceTimer = 0;
    kart.justLanded = false;
    kart.peakFallSpeed = 0;
    kart.committedDriftDir = 0;
    kart.pendingDriftDir = 0;
    kart.driftHopTimer = 0;
    kart.driftCharge = 0;
    kart.driftTier = 0;
    kart.prevPos.copy(pos);
    kart.currPos.copy(pos);
    kart.interpPos.copy(pos);
    kart.prevQuat.copy(this.tmpQuatA);
    kart.currQuat.copy(this.tmpQuatA);
    kart.interpQuat.copy(this.tmpQuatA);
  }

  public updateKartDrive(id: string, cmd: KartDriveCommand): void {
    const kart = this.karts.get(id);
    if (!kart) return;
    kart.lastCommand = cmd;
  }

  public jumpKart(id: string, verticalVelocity: number): void {
    const kart = this.karts.get(id);
    if (!kart) return;
    if (this.isKartGrounded(id) || kart.coyoteTimer > 0) {
      const vel = kart.body.linvel();
      if (vel.y < verticalVelocity) {
        kart.body.setLinvel({ x: vel.x, y: verticalVelocity, z: vel.z }, true);
      }
      kart.launchGraceTimer = Math.max(kart.launchGraceTimer, LAUNCH_GRACE_SEC);
      kart.wasGrounded = false;
      kart.coyoteTimer = 0;
      kart.jumpBufferTimer = 0;
      kart.jumpRising = true;
    } else {
      // Buffer jump input for 120ms so pressing slightly before landing fires cleanly on touchdown!
      kart.jumpBufferTimer = JUMP_BUFFER_SEC;
      kart.bufferedJumpImpulse = verticalVelocity;
    }
  }

  public requestBufferedJump(id: string, verticalVelocity = 11.5): void {
    const kart = this.karts.get(id);
    if (!kart) return;
    kart.jumpBufferTimer = JUMP_BUFFER_SEC;
    kart.bufferedJumpImpulse = verticalVelocity;
  }

  public getLastLandingSpeed(id: string): number {
    return this.karts.get(id)?.lastLandingSpeed ?? 0;
  }

  public consumeLanding(id: string): { landed: boolean; impactSpeed: number } {
    const kart = this.karts.get(id);
    if (!kart || !kart.justLanded) {
      return { landed: false, impactSpeed: 0 };
    }
    kart.justLanded = false;
    return { landed: true, impactSpeed: kart.lastLandingSpeed };
  }

  public getKartDriftState(id: string): KartDriftState | null {
    const kart = this.karts.get(id);
    if (!kart) return null;
    return {
      isDrifting: kart.committedDriftDir !== 0,
      isHopping: kart.driftHopTimer > 0,
      direction: kart.committedDriftDir,
      charge: kart.driftCharge,
      tier: kart.driftTier,
      releasedTier: kart.releasedDriftTier,
    };
  }

  public consumeDriftRelease(id: string): 0 | 1 | 2 | 3 {
    const kart = this.karts.get(id);
    if (!kart) return 0;
    const tier = kart.releasedDriftTier;
    kart.releasedDriftTier = 0;
    return tier;
  }

  public launchOffRamp(id: string, verticalVelocity: number, sample: TrackSample): void {
    const kart = this.karts.get(id);
    if (!kart) return;
    const { flatFwdX, flatFwdZ, flatRightX, flatRightZ } = this.fillHorizontalFrame(sample);
    const vel = kart.body.linvel();
    const fwdSpeed = Math.max(
      vel.x * flatFwdX + vel.z * flatFwdZ,
      kart.lastCommand?.targetSpeed ?? 16
    );
    // Dampen any stray horizontal sideways velocity so ramp launches track cleanly forward
    const rawLatSpeed = vel.x * flatRightX + vel.z * flatRightZ;
    const latSpeed = THREE.MathUtils.clamp(rawLatSpeed * 0.22, -3.0, 3.0);
    const nextY = Math.max(vel.y, verticalVelocity);
    kart.body.setLinvel(
      {
        x: flatFwdX * fwdSpeed + flatRightX * latSpeed,
        y: nextY,
        z: flatFwdZ * fwdSpeed + flatRightZ * latSpeed,
      },
      true
    );
    const av = kart.body.angvel();
    kart.body.setAngvel({ x: av.x * 0.3, y: av.y * 0.15, z: av.z * 0.15 }, true);
    // Fix B8: 120ms post-launch ground-contact grace prevents next-frame wheel contact from wiping airborne/ramp state!
    kart.launchGraceTimer = LAUNCH_GRACE_SEC;
    kart.wasGrounded = false;
    kart.justLanded = false;
    kart.peakFallSpeed = 0;
    kart.coyoteTimer = 0;
    kart.jumpRising = false;
  }

  public applyBumpImpulse(id: string, impulseVec: THREE.Vector3, yawImpulse = 0): void {
    const kart = this.karts.get(id);
    if (!kart) return;
    const mass = Math.max(1, kart.body.mass());
    kart.body.applyImpulse(
      {
        x: impulseVec.x * mass,
        y: impulseVec.y * mass,
        z: impulseVec.z * mass,
      },
      true
    );
    if (Math.abs(yawImpulse) > 0.0001) {
      kart.body.applyTorqueImpulse({ x: 0, y: yawImpulse * mass, z: 0 }, true);
    }
    kart.bumpGraceTimer = Math.max(kart.bumpGraceTimer, 0.28);
  }

  public isKartGrounded(id: string): boolean {
    const kart = this.karts.get(id);
    if (!kart) return true;
    if (kart.launchGraceTimer > 0) return false;
    for (let i = 0; i < 4; i++) {
      if (kart.controller.wheelIsInContact(i)) return true;
    }
    return false;
  }

  public dampForDrama(): void {
    this.accumulator = 0;
    this.interpAlpha = 1;
    for (const kart of this.karts.values()) {
      const t = kart.body.translation();
      const r = kart.body.rotation();
      kart.prevPos.set(t.x, t.y, t.z);
      kart.currPos.set(t.x, t.y, t.z);
      kart.interpPos.set(t.x, t.y, t.z);
      kart.prevQuat.set(r.x, r.y, r.z, r.w).normalize();
      kart.currQuat.copy(kart.prevQuat);
      kart.interpQuat.copy(kart.prevQuat);
    }
  }

  public step(simDt: number, track: RallyTrack): PhysicsStepResult {
    const kartCollisions = this.stepCollisions;
    kartCollisions.length = 0;
    if (!this.world || !this.eventQueue) {
      return this.stepResult;
    }

    const clampedDt = Math.min(Math.max(simDt, 0), 0.05);
    if (clampedDt <= 0) {
      return this.stepResult;
    }

    this.accumulator += clampedDt;
    let substeps = 0;
    const seenPairs = this.stepSeenPairs;
    seenPairs.clear();

    const recordPair = (id1: string, id2: string): void => {
      if (id1 === id2) return;
      const key = id1 < id2 ? `${id1}|${id2}` : `${id2}|${id1}`;
      if (!seenPairs.has(key)) {
        seenPairs.add(key);
        kartCollisions.push(id1 < id2 ? [id1, id2] : [id2, id1]);
      }
    };

    while (this.accumulator >= FIXED_DT && substeps < MAX_SUBSTEPS) {
      // Snapshot previous transforms right before stepping
      // Note: Do NOT reset kart.justLanded here! It latches across substeps until consumed by getKartPose().
      for (const kart of this.karts.values()) {
        const t = kart.body.translation();
        const r = kart.body.rotation();
        kart.prevPos.set(t.x, t.y, t.z);
        kart.prevQuat.set(r.x, r.y, r.z, r.w);
      }
      for (const d of this.debrisList) {
        const t = d.body.translation();
        const r = d.body.rotation();
        d.prevPos.set(t.x, t.y, t.z);
        d.prevQuat.set(r.x, r.y, r.z, r.w);
      }

      // Apply vehicle suspension & toddler-safe arcade steering/speed governors
      for (const kart of this.karts.values()) {
        this.stepKartControl(kart, track, FIXED_DT);
      }

      this.world.step(this.eventQueue);

      // Drain kart-to-kart collision events
      this.eventQueue.drainCollisionEvents((h1, h2, started) => {
        if (!started) return;
        const id1 = this.colliderHandleToKartId.get(h1);
        const id2 = this.colliderHandleToKartId.get(h2);
        if (id1 && id2) {
          recordPair(id1, id2);
        }
      });

      // Also detect active ongoing player-vs-AI contacts so grazing/post-cooldown bumps never miss
      const playerKart = this.karts.get('player');
      if (playerKart) {
        for (const [otherId, otherKart] of this.karts) {
          if (otherId === 'player') continue;
          let touching = false;
          this.world.contactPair(playerKart.collider, otherKart.collider, (manifold) => {
            if (manifold.numContacts() > 0) {
              touching = true;
            }
          });
          if (touching) {
            recordPair('player', otherId);
          }
        }
      }

      // Update current transforms, anti-flip clamps & persistent in-place telemetry
      for (const kart of this.karts.values()) {
        this.postStepKart(kart, FIXED_DT);
      }

      // Update & age debris
      for (let i = this.debrisList.length - 1; i >= 0; i--) {
        const d = this.debrisList[i];
        d.life -= FIXED_DT;
        if (d.life <= 0) {
          this.expiredDebrisMeshes.push(d.mesh);
          try {
            this.world.removeRigidBody(d.body);
          } catch {
            // Ignore
          }
          this.debrisList.splice(i, 1);
          continue;
        }
        const t = d.body.translation();
        const r = d.body.rotation();
        d.currPos.set(t.x, t.y, t.z);
        d.currQuat.set(r.x, r.y, r.z, r.w);
      }

      this.accumulator -= FIXED_DT;
      substeps++;
    }

    this.interpAlpha = THREE.MathUtils.clamp(this.accumulator / FIXED_DT, 0, 1);
    const alpha = this.interpAlpha;

    for (const kart of this.karts.values()) {
      kart.interpPos.lerpVectors(kart.prevPos, kart.currPos, alpha);
      kart.interpQuat.slerpQuaternions(kart.prevQuat, kart.currQuat, alpha);
    }
    for (const d of this.debrisList) {
      d.interpPos.lerpVectors(d.prevPos, d.currPos, alpha);
      d.interpQuat.slerpQuaternions(d.prevQuat, d.currQuat, alpha);
    }

    return this.stepResult;
  }

  private stepKartControl(kart: KartEntity, track: RallyTrack, dt: number): void {
    const cmd = kart.lastCommand;
    if (!cmd) {
      kart.controller.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC, WHEEL_RAYCAST_GROUPS);
      return;
    }

    if (kart.bumpGraceTimer > 0) {
      kart.bumpGraceTimer = Math.max(0, kart.bumpGraceTimer - dt);
    }

    let smp = cmd.trackSample;
    const t = kart.body.translation();
    const r = kart.body.rotation();
    this.tmpVecA.set(t.x, t.y, t.z);
    this.tmpQuatA.set(r.x, r.y, r.z, r.w);

    if (cmd.lockToGrid) {
      const slotPos = this.tmpVecB
        .copy(smp.position)
        .addScaledVector(smp.right, cmd.desiredLaneX ?? 0);
      const currentHeightAlongUp = this.tmpVecC.copy(this.tmpVecA).sub(slotPos).dot(smp.up);
      const clampedUp = THREE.MathUtils.clamp(currentHeightAlongUp, REST_RIDE_HEIGHT * 0.72, 1.8);
      slotPos.addScaledVector(smp.up, clampedUp);

      kart.body.setTranslation({ x: slotPos.x, y: slotPos.y, z: slotPos.z }, true);

      this.tmpLeft.copy(smp.right).negate();
      this.tmpMat4.makeBasis(this.tmpLeft, smp.up, smp.tangent);
      this.tmpQuatB.setFromRotationMatrix(this.tmpMat4);
      kart.body.setRotation(
        {
          x: this.tmpQuatB.x,
          y: this.tmpQuatB.y,
          z: this.tmpQuatB.z,
          w: this.tmpQuatB.w,
        },
        true
      );

      const vel = kart.body.linvel();
      kart.body.setLinvel({ x: 0, y: THREE.MathUtils.clamp(vel.y, -8, 2), z: 0 }, true);
      kart.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

      for (let i = 0; i < 4; i++) {
        kart.controller.setWheelEngineForce(i, 0);
        kart.controller.setWheelSteering(i, 0);
        kart.controller.setWheelBrake(i, 20);
        kart.controller.setWheelFrictionSlip(i, 2.6);
      }
      kart.controller.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC, WHEEL_RAYCAST_GROUPS);
      if (cmd.gridS !== undefined) {
        kart.lastControlS = cmd.gridS;
      }
      return;
    }

    const prevSmp = Number.isFinite(kart.lastControlS)
      ? track.sampleAtInto(kart.lastControlS, this.tmpPrevSample)
      : cmd.trackSample;
    const prevFrame = this.fillHorizontalFrame(prevSmp);
    const prevFwdX = prevFrame.flatFwdX;
    const prevFwdZ = prevFrame.flatFwdZ;
    const prevRightX = prevFrame.flatRightX;
    const prevRightZ = prevFrame.flatRightZ;

    if (Number.isFinite(kart.lastControlS)) {
      const ds =
        (this.tmpVecA.x - prevSmp.position.x) * prevFwdX +
        (this.tmpVecA.z - prevSmp.position.z) * prevFwdZ;
      if (Math.abs(ds) < 12) {
        kart.lastControlS = THREE.MathUtils.clamp(kart.lastControlS + ds, -10, track.length + 50);
        smp = track.sampleAtInto(kart.lastControlS, this.tmpCurrSample);
      }
    }

    const { flatFwdX, flatFwdZ, flatRightX, flatRightZ, cosBank, tanXZ } =
      this.fillHorizontalFrame(smp);

    // 1. Update Coyote Time, Jump Buffer, and Committed Hop-Drift State Machine
    const grounded = this.isKartGrounded(kart.id);
    if (grounded) {
      kart.coyoteTimer = COYOTE_TIME_SEC;
    } else if (kart.coyoteTimer > 0) {
      kart.coyoteTimer = Math.max(0, kart.coyoteTimer - dt);
    }

    const jumpEdge = Boolean(cmd.jumpJustPressed) || (cmd.isJumping && !kart.wasJumpPressed);
    if (jumpEdge) {
      kart.jumpBufferTimer = JUMP_BUFFER_SEC;
      kart.bufferedJumpImpulse = cmd.jumpImpulse ?? 11.5;
    } else if (kart.jumpBufferTimer > 0) {
      kart.jumpBufferTimer = Math.max(0, kart.jumpBufferTimer - dt);
    }
    kart.wasJumpPressed = Boolean(cmd.isJumping || cmd.jumpHeld);

    const driftRequested = Boolean(cmd.driftPressed ?? cmd.isDrifting);
    let triggerDriftHop = false;
    if (driftRequested && !kart.wasDriftPressed && (grounded || kart.coyoteTimer > 0)) {
      // Committed 90ms entry hop!
      kart.driftHopTimer = DRIFT_HOP_DURATION_SEC;
      kart.pendingDriftDir =
        Math.abs(cmd.steerInput) > DRIFT_LOCK_STEER_THRESHOLD
          ? cmd.steerInput > 0
            ? 1
            : -1
          : 0;
      triggerDriftHop = true;
    }

    if (driftRequested) {
      if (kart.driftHopTimer > 0) {
        kart.driftHopTimer = Math.max(0, kart.driftHopTimer - dt);
        if (kart.pendingDriftDir === 0 && Math.abs(cmd.steerInput) > DRIFT_LOCK_STEER_THRESHOLD) {
          kart.pendingDriftDir = cmd.steerInput > 0 ? 1 : -1;
        }
        // Lock direction as soon as the 90ms hop finishes (or upon landing)
        if (kart.driftHopTimer <= 0) {
          const lockDir: -1 | 0 | 1 =
            kart.pendingDriftDir !== 0
              ? kart.pendingDriftDir
              : Math.abs(cmd.steerInput) > DRIFT_LOCK_STEER_THRESHOLD
                ? cmd.steerInput > 0
                  ? 1
                  : -1
                : 0;
          kart.committedDriftDir = lockDir;
        }
      } else if (kart.committedDriftDir === 0 && grounded) {
        if (Math.abs(cmd.steerInput) > DRIFT_LOCK_STEER_THRESHOLD) {
          kart.committedDriftDir = cmd.steerInput > 0 ? 1 : -1;
        }
      }

      if (kart.committedDriftDir !== 0 && grounded) {
        const steerAlign = THREE.MathUtils.clamp(cmd.steerInput * kart.committedDriftDir, -1, 1);
        const arcChargeScale = THREE.MathUtils.lerp(0.78, 1.18, (steerAlign + 1) * 0.5);
        const mult = cmd.driftChargeMult ?? 1.0;
        kart.driftCharge = Math.min(1, kart.driftCharge + (dt / 2.1) * mult * arcChargeScale);
        kart.driftTier =
          kart.driftCharge >= 0.92
            ? 3
            : kart.driftCharge >= 0.60
              ? 2
              : kart.driftCharge >= 0.26
                ? 1
                : 0;
      }
    } else {
      if (kart.driftTier > 0) {
        kart.releasedDriftTier = kart.driftTier;
      }
      kart.driftHopTimer = 0;
      kart.pendingDriftDir = 0;
      kart.committedDriftDir = 0;
      kart.driftCharge = 0;
      kart.driftTier = 0;
    }
    kart.wasDriftPressed = driftRequested;

    const committedDrifting = driftRequested && kart.committedDriftDir !== 0;

    // 2. Configure 4-wheel steering, slip, and drive force (for realistic squat/dive/roll)
    const steerAngle = THREE.MathUtils.clamp(-cmd.steerInput * 0.42, -0.45, 0.45);
    const slip = committedDrifting || cmd.isDrifting || cmd.isInMud ? 1.05 : 2.6;
    const rawVel = kart.body.linvel();
    const currentForwardSpeed = rawVel.x * prevFwdX + rawVel.z * prevFwdZ;

    const speedDiff = cmd.targetSpeed - currentForwardSpeed;
    const engineForce = grounded ? THREE.MathUtils.clamp(speedDiff * 420, -1800, 3400) : 0;
    const brakeForce = cmd.targetSpeed < 0.5 && currentForwardSpeed > 0.5 ? 25 : 0;

    kart.controller.setWheelSteering(0, steerAngle);
    kart.controller.setWheelSteering(1, steerAngle);
    for (let i = 0; i < 4; i++) {
      kart.controller.setWheelFrictionSlip(i, slip);
      kart.controller.setWheelBrake(i, brakeForce);
      kart.controller.setWheelEngineForce(i, i >= 2 ? engineForce : engineForce * 0.25);
    }

    // Run Rapier raycast suspension (ONLY hits static road/ramps!)
    kart.controller.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC, WHEEL_RAYCAST_GROUPS);

    // 3. Toddler-safe Arcade Velocity Governor (parallel-transported in pure XZ coordinates)
    const postVel = kart.body.linvel();

    // Height-invariant lane offset from track center
    const currLaneX =
      ((this.tmpVecA.x - smp.position.x) * flatRightX +
        (this.tmpVecA.z - smp.position.z) * flatRightZ) /
      cosBank;
    const maxSafeLane = Math.max(2, track.roadHalfWidth - 1.75);

    const forwardAlpha = grounded ? 1 - Math.exp(-6.2 * dt) : 1 - Math.exp(-0.9 * dt);
    const postFwdSpeed = postVel.x * prevFwdX + postVel.z * prevFwdZ;
    const nextForwardSpeed = THREE.MathUtils.lerp(
      postFwdSpeed,
      cmd.targetSpeed,
      forwardAlpha
    );

    let desiredRightVel = 0;
    if (cmd.desiredLaneX !== null && !committedDrifting) {
      const clampedTarget = THREE.MathUtils.clamp(cmd.desiredLaneX, -maxSafeLane, maxSafeLane);
      const laneErr = clampedTarget - currLaneX;
      desiredRightVel = THREE.MathUtils.clamp(laneErr * 6.5, -18, 18);
    } else if (committedDrifting) {
      // Committed drift arc: steering widens (counter-steer) or tightens (same-side) without cancelling drift!
      const steerAlign = THREE.MathUtils.clamp(cmd.steerInput * kart.committedDriftDir, -1, 1);
      const arcFactor = THREE.MathUtils.lerp(0.24, 1.38, (steerAlign + 1) * 0.5);
      const steerSpeedScale = 12.5 + cmd.targetSpeed * 0.16;
      desiredRightVel = kart.committedDriftDir * steerSpeedScale * arcFactor;
    } else {
      const airSteerScale = grounded ? 1.0 : 0.55;
      const steerSpeedScale = (12.5 + cmd.targetSpeed * 0.16) * airSteerScale;
      desiredRightVel = cmd.steerInput * steerSpeedScale * (cmd.isDrifting ? 1.16 : 1.0);
    }

    // Soft guardrail pushback if approaching road outer curb
    if (currLaneX > maxSafeLane) {
      desiredRightVel = Math.min(desiredRightVel, -(currLaneX - maxSafeLane) * 8.0);
    } else if (currLaneX < -maxSafeLane) {
      desiredRightVel = Math.max(desiredRightVel, -(currLaneX + maxSafeLane) * 8.0);
    }

    const latStiffness =
      kart.bumpGraceTimer > 0
        ? 3.0
        : committedDrifting || cmd.isDrifting
          ? 6.5
          : grounded
            ? 11.5
            : 12.0;
    const latAlpha = 1 - Math.exp(-latStiffness * dt);
    const postRightVel = postVel.x * prevRightX + postVel.z * prevRightZ;
    const clampedBaseRight =
      kart.bumpGraceTimer > 0 ? postRightVel : THREE.MathUtils.clamp(postRightVel, -15, 15);
    let nextRightVel = THREE.MathUtils.lerp(clampedBaseRight, desiredRightVel, latAlpha);
    if (kart.bumpGraceTimer <= 0) {
      nextRightVel = THREE.MathUtils.clamp(nextRightVel, -15, 15);
    }

    // Reconstruct horizontal velocity in current XZ frame (exact curve parallel transport)
    const horizSpeedVecX = flatFwdX * nextForwardSpeed + flatRightX * nextRightVel;
    const horizSpeedVecZ = flatFwdZ * nextForwardSpeed + flatRightZ * nextRightVel;
    let nextVelY = postVel.y;

    // Gentle slope follow when grounded so downhill / uphill transitions stay smooth without launching unexpectedly
    if (grounded && nextVelY < 6.0 && !triggerDriftHop) {
      const slopeFwdY = tanXZ > 0.25 ? smp.tangent.y / tanXZ : 0;
      const slopeRightY = smp.right.y / cosBank;
      const roadSlopeY = slopeFwdY * nextForwardSpeed + slopeRightY * nextRightVel;
      nextVelY = THREE.MathUtils.lerp(
        nextVelY,
        Math.max(nextVelY, roadSlopeY),
        1 - Math.exp(-4.0 * dt)
      );
    }

    // Crisp 90ms drift-entry hop
    if (triggerDriftHop && nextVelY < DRIFT_HOP_VELOCITY) {
      nextVelY = DRIFT_HOP_VELOCITY;
      kart.launchGraceTimer = Math.max(kart.launchGraceTimer, 0.045);
      kart.wasGrounded = false;
    }

    // Coyote-time + 120ms input-buffered jump execution
    if (kart.jumpBufferTimer > 0 && (grounded || kart.coyoteTimer > 0)) {
      if (nextVelY < kart.bufferedJumpImpulse) {
        nextVelY = kart.bufferedJumpImpulse;
      }
      kart.jumpBufferTimer = 0;
      kart.coyoteTimer = 0;
      kart.launchGraceTimer = Math.max(kart.launchGraceTimer, LAUNCH_GRACE_SEC);
      kart.wasGrounded = false;
      kart.jumpRising = true;
    }

    // Variable jump height: releasing jump early trims apex cleanly
    if (kart.jumpRising) {
      if (nextVelY <= 0.1 || grounded) {
        kart.jumpRising = false;
      } else if (cmd.jumpHeld === false && nextVelY > 3.2) {
        nextVelY *= Math.pow(0.38, dt * 10);
      }
    }

    if (
      Number.isFinite(horizSpeedVecX) &&
      Number.isFinite(nextVelY) &&
      Number.isFinite(horizSpeedVecZ)
    ) {
      kart.body.setLinvel({ x: horizSpeedVecX, y: nextVelY, z: horizSpeedVecZ }, true);
    }

    // 4. Soft PD Uprighting + Yaw Steering Alignment (prevents spinning out or flipping!)
    this.tmpUp.set(0, 1, 0).applyQuaternion(this.tmpQuatA).normalize();
    this.tmpFwd.set(0, 0, 1).applyQuaternion(this.tmpQuatA).normalize();

    this.tmpDesiredUp.copy(grounded ? smp.up : WORLD_UP).normalize();
    if (!grounded) {
      this.tmpDesiredUp.lerp(smp.up, 0.45).normalize();
    }

    const yawFromMove = Math.atan2(nextRightVel, Math.max(nextForwardSpeed, 8));
    let yawOffset: number;
    if (committedDrifting) {
      // Dedicated 18..32 deg committed body drift yaw angle!
      const steerAlign = THREE.MathUtils.clamp(cmd.steerInput * kart.committedDriftDir, -1, 1);
      const driftBodyYaw =
        THREE.MathUtils.lerp(DRIFT_YAW_MIN_RAD, DRIFT_YAW_MAX_RAD, (steerAlign + 1) * 0.5) *
        kart.committedDriftDir;
      yawOffset = THREE.MathUtils.clamp(driftBodyYaw + yawFromMove * 0.18, -0.64, 0.64);
    } else {
      const driftYawExtra = cmd.isDrifting ? Math.sign(cmd.steerInput) * 0.24 : 0;
      yawOffset = THREE.MathUtils.clamp(yawFromMove + driftYawExtra, -0.58, 0.58);
    }

    this.tmpDesiredFwd
      .copy(smp.tangent)
      .addScaledVector(smp.right, Math.sin(yawOffset) * 0.72)
      .normalize();

    // Up-alignment torque axis = currUp x desiredUp
    const upAxis = this.tmpVecB.crossVectors(this.tmpUp, this.tmpDesiredUp);
    // Yaw-alignment torque axis = currFwd x desiredFwd (projected onto desiredUp)
    const yawAxis = this.tmpVecC.crossVectors(this.tmpFwd, this.tmpDesiredFwd);
    const yawErr = yawAxis.dot(this.tmpDesiredUp);

    const angVel = kart.body.angvel();
    const angKp = 11.0;
    const yawKp = 9.5;
    const damp = 0.78;
    const nextAngX = THREE.MathUtils.clamp(angVel.x * damp + upAxis.x * angKp, -4.5, 4.5);
    const nextAngY = THREE.MathUtils.clamp(angVel.y * damp + this.tmpDesiredUp.y * yawErr * yawKp, -4.5, 4.5);
    const nextAngZ = THREE.MathUtils.clamp(angVel.z * damp + upAxis.z * angKp, -4.5, 4.5);

    if (Number.isFinite(nextAngX) && Number.isFinite(nextAngY) && Number.isFinite(nextAngZ)) {
      kart.body.setAngvel({ x: nextAngX, y: nextAngY, z: nextAngZ }, true);
    }
  }

  private postStepKart(kart: KartEntity, dt: number): void {
    const t = kart.body.translation();
    const r = kart.body.rotation();

    if (!Number.isFinite(t.x) || !Number.isFinite(t.y) || !Number.isFinite(t.z)) {
      kart.body.setTranslation(
        { x: kart.prevPos.x, y: kart.prevPos.y, z: kart.prevPos.z },
        true
      );
      kart.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }

    kart.currPos.set(t.x, t.y, t.z);
    kart.currQuat.set(r.x, r.y, r.z, r.w).normalize();

    if (kart.launchGraceTimer > 0) {
      kart.launchGraceTimer = Math.max(0, kart.launchGraceTimer - dt);
    }

    // Hard toddler-safe pitch/roll clamp (+-22 deg) relative to track frame
    const cmd = kart.lastCommand;
    const smpUp = cmd ? cmd.trackSample.up : WORLD_UP;

    this.tmpFwd.set(0, 0, 1).applyQuaternion(kart.currQuat).normalize();
    this.tmpLeft.set(1, 0, 0).applyQuaternion(kart.currQuat).normalize();
    this.tmpUp.set(0, 1, 0).applyQuaternion(kart.currQuat).normalize();

    // If inverted or tilted past 22 deg, clamp gracefully
    const upDot = this.tmpUp.dot(smpUp);
    if (upDot < Math.cos(MAX_PITCH_ROLL_RAD)) {
      this.tmpEuler.setFromQuaternion(kart.currQuat, 'YXZ');
      this.tmpEuler.x = THREE.MathUtils.clamp(this.tmpEuler.x, -MAX_PITCH_ROLL_RAD, MAX_PITCH_ROLL_RAD);
      this.tmpEuler.z = THREE.MathUtils.clamp(this.tmpEuler.z, -MAX_PITCH_ROLL_RAD, MAX_PITCH_ROLL_RAD);
      kart.currQuat.setFromEuler(this.tmpEuler);
      kart.body.setRotation(
        {
          x: kart.currQuat.x,
          y: kart.currQuat.y,
          z: kart.currQuat.z,
          w: kart.currQuat.w,
        },
        true
      );
      const av = kart.body.angvel();
      kart.body.setAngvel({ x: av.x * 0.2, y: av.y, z: av.z * 0.2 }, true);
    }

    // Read 4-wheel suspension telemetry directly into persistent mutable object (zero allocations!)
    let inContactCount = 0;
    let reachSum = 0;
    let sideImpulseSum = 0;
    const tel = kart.telemetry;
    const compressions = tel.wheelCompressions;

    for (let i = 0; i < 4; i++) {
      const inContact = kart.controller.wheelIsInContact(i);
      if (inContact) {
        inContactCount++;
        const suspLen = kart.controller.wheelSuspensionLength(i) ?? WHEEL_REST_LENGTH;
        reachSum += suspLen + WHEEL_RADIUS - WHEEL_CONN_Y;
        compressions[i] = THREE.MathUtils.clamp(
          (WHEEL_REST_LENGTH - suspLen) / WHEEL_MAX_TRAVEL,
          0,
          1
        );
        sideImpulseSum += Math.abs(kart.controller.wheelSideImpulse(i) ?? 0);
      } else {
        compressions[i] = 0;
      }
    }

    const linVel = kart.body.linvel();
    const isGrounded = inContactCount > 0 && kart.launchGraceTimer <= 0;
    if (!isGrounded) {
      if (linVel.y < 0) {
        kart.peakFallSpeed = Math.max(kart.peakFallSpeed, -linVel.y);
      }
    } else if (!kart.wasGrounded) {
      // Latch landing across physics substeps until consumed by GameSimulation!
      kart.justLanded = true;
      kart.lastLandingSpeed = Math.max(kart.peakFallSpeed, Math.abs(linVel.y));
      kart.peakFallSpeed = 0;
    } else {
      kart.peakFallSpeed = 0;
    }
    kart.wasGrounded = isGrounded;

    const targetReach = isGrounded ? reachSum / inContactCount : REST_RIDE_HEIGHT + 0.1;
    kart.smoothedWheelReach = THREE.MathUtils.lerp(
      kart.smoothedWheelReach,
      targetReach,
      isGrounded ? 0.55 : 0.2
    );

    const chassisPitch = THREE.MathUtils.clamp(
      Math.asin(THREE.MathUtils.clamp(this.tmpFwd.dot(smpUp), -1, 1)),
      -MAX_PITCH_ROLL_RAD,
      MAX_PITCH_ROLL_RAD
    );
    const chassisRoll = THREE.MathUtils.clamp(
      Math.asin(THREE.MathUtils.clamp(this.tmpLeft.dot(smpUp), -1, 1)),
      -MAX_PITCH_ROLL_RAD,
      MAX_PITCH_ROLL_RAD
    );

    const avgSideImpulse = inContactCount > 0 ? sideImpulseSum / inContactCount : 0;
    const driftBoost = cmd?.isDrifting || kart.committedDriftDir !== 0 ? 0.45 : 0;
    const lateralSlip = THREE.MathUtils.clamp(avgSideImpulse / 48 + driftBoost, 0, 1);

    let groundClearance = 0;
    if (!isGrounded && cmd) {
      this.tmpVecB
        .copy(kart.currPos)
        .addScaledVector(this.tmpUp, -kart.smoothedWheelReach)
        .sub(cmd.trackSample.position);
      groundClearance = Math.max(0, this.tmpVecB.dot(smpUp));
    }

    tel.chassisPitch = chassisPitch;
    tel.chassisRoll = chassisRoll;
    tel.lateralSlip = lateralSlip;
    tel.groundClearance = groundClearance;
    tel.isPhysicsDriven = true;
  }

  public getKartPose(
    id: string,
    hintS: number,
    track: RallyTrack,
    outPose?: KartPhysicsPose
  ): KartPhysicsPose | null {
    const kart = this.karts.get(id);
    if (!kart) return null;

    this.tmpUp.set(0, 1, 0).applyQuaternion(kart.interpQuat).normalize();
    const tireBottomPos = this.tmpVecA
      .copy(kart.interpPos)
      .addScaledVector(this.tmpUp, -kart.smoothedWheelReach);

    // Zero-allocation LUT projection & track sample lookup
    const proj = track.projectWorldToTrackFast(
      tireBottomPos.x,
      tireBottomPos.z,
      hintS,
      this.tmpProjResult,
      tireBottomPos.y
    );
    const smp = track.sampleAtInto(proj.s, this.tmpCurrSample);
    const { flatFwdX, flatFwdZ } = this.fillHorizontalFrame(smp);

    const rawVel = kart.body.linvel();
    const vel = this.tmpVecB.set(rawVel.x, rawVel.y, rawVel.z);
    const forwardSpeed = vel.x * flatFwdX + vel.z * flatFwdZ;

    const isGrounded = this.isKartGrounded(id);
    let groundClearance = 0;
    if (!isGrounded) {
      groundClearance = Math.max(
        0,
        this.tmpVecC.copy(tireBottomPos).sub(smp.position).dot(smp.up)
      );
    }

    kart.telemetry.groundClearance = groundClearance;

    const pose: KartPhysicsPose = outPose ?? {
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      velocity: new THREE.Vector3(),
      s: 0,
      laneX: 0,
      forwardSpeed: 0,
      groundClearance: 0,
      isGrounded: true,
      justLanded: false,
      lastLandingSpeed: 0,
      telemetry: kart.telemetry,
    };

    pose.position.copy(tireBottomPos);
    pose.quaternion.copy(kart.interpQuat);
    pose.velocity.copy(vel);
    pose.s = proj.s;
    pose.laneX = proj.laneX;
    pose.forwardSpeed = forwardSpeed;
    pose.groundClearance = groundClearance;
    pose.isGrounded = isGrounded;
    // Consume substep-latched landing event once per game tick!
    pose.justLanded = kart.justLanded;
    pose.lastLandingSpeed = kart.lastLandingSpeed;
    kart.justLanded = false;
    // Reuse persistent per-kart telemetry object (zero allocation & zero cross-kart aliasing)
    pose.telemetry = kart.telemetry;
    return pose;
  }

  public spawnDebris(
    mesh: THREE.Group,
    worldPos: THREE.Vector3,
    velocity: THREE.Vector3,
    angVel: THREE.Vector3,
    lifetime = 2.4,
    halfExtent = 0.28
  ): boolean {
    if (!this.world || !VehiclePhysicsWorld.isReady()) {
      return false;
    }

    // Pool cap at 24 active debris bodies
    while (this.debrisList.length >= MAX_DEBRIS_COUNT) {
      const oldest = this.debrisList.shift();
      if (oldest) {
        this.expiredDebrisMeshes.push(oldest.mesh);
        try {
          this.world.removeRigidBody(oldest.body);
        } catch {
          // Ignore
        }
      }
    }

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(worldPos.x, worldPos.y, worldPos.z)
      .setLinvel(velocity.x, velocity.y, velocity.z)
      .setAngvel({ x: angVel.x, y: angVel.y, z: angVel.z })
      .setLinearDamping(0.25)
      .setAngularDamping(0.35);

    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(halfExtent, halfExtent, halfExtent)
      .setMass(8.0)
      .setRestitution(0.55)
      .setFriction(0.45)
      .setCollisionGroups(DEBRIS_GROUPS);
    this.world.createCollider(colDesc, body);

    const initNextPos = worldPos.clone().addScaledVector(velocity, FIXED_DT * 1.4);
    const entry: DebrisEntity = {
      body,
      mesh,
      prevPos: worldPos.clone(),
      currPos: initNextPos,
      interpPos: worldPos.clone(),
      prevQuat: mesh.quaternion.clone(),
      currQuat: mesh.quaternion.clone(),
      interpQuat: mesh.quaternion.clone(),
      life: lifetime,
      maxLife: lifetime,
    };
    this.debrisList.push(entry);
    return true;
  }

  public getActiveDebris(): ReadonlyArray<ActiveDebrisPose> {
    return this.debrisList.map((d) => ({
      mesh: d.mesh,
      position: d.interpPos,
      quaternion: d.interpQuat,
      scale: d.life < 0.45 ? Math.max(0.05, d.life / 0.45) : 1.0,
      remainingLife: d.life,
    }));
  }

  public drainExpiredDebris(): THREE.Group[] {
    if (this.expiredDebrisMeshes.length === 0) return [];
    const out = this.expiredDebrisMeshes.slice();
    this.expiredDebrisMeshes.length = 0;
    return out;
  }

  public projectWorldToTrack(
    worldPos: THREE.Vector3,
    hintS: number,
    track: RallyTrack,
    out?: { s: number; laneX: number }
  ): { s: number; laneX: number } {
    const target = out ?? { s: 0, laneX: 0 };
    return track.projectWorldToTrackFast(worldPos.x, worldPos.z, hintS, target, worldPos.y);
  }
}
