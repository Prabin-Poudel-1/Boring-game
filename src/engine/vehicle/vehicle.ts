import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { DATUM_METRES } from '../../config/simulation'
import { airDensityRatio, altitudePowerFactor, computeAeroForces } from './aero'
import { AMBIENT_BRAKE_TEMP_C, computeWheelBrakeTorque, stepBrakeTemperature } from './brakes'
import {
  computeEngineRpm,
  computeEngineTorque,
  distributeDrivetrainTorque,
  selectNextGear,
} from './drivetrain'
import { BODY_RIDE_HEIGHT, CHASSIS_COLLIDER_OFFSET_Y, getVehicleSpec } from './spec'
import {
  applyCounterSteerAssist,
  computeAckermannAngles,
  maxSteerAngleAtSpeed,
  stepSteeringRack,
} from './steering'
import { classifySurfaceAt, getSurfaceProperties, sampleSurfaceMicroBump } from './surface'
import { solveFourCornerSuspension, type SuspensionHit } from './suspension'
import {
  applyFrictionEllipse,
  computeLateralForce,
  computeLongitudinalForce,
  computeRollingResistance,
  computeSlipAngle,
  computeSlipRatio,
  effectiveSurfaceFriction,
} from './tire'
import type {
  DriveMode,
  GearState,
  SurfaceKind,
  SuspensionCornerState,
  VehicleControlInput,
  VehiclePoseSnapshot,
  VehiclePresetId,
  VehicleSpec,
  VehicleTelemetry,
  WheelId,
  WheelRuntimeState,
  WheelSpec,
} from './types'

export const VEHICLE_SUBSTEPS = 4
const RAY_ORIGIN_LIFT = 0.14
const WHEEL_IDS: WheelId[] = ['fl', 'fr', 'rl', 'rr']

function createEmptySuspension(): SuspensionCornerState {
  return {
    grounded: false,
    compression: 0,
    compressionRatio: 0,
    compressionSpeed: 0,
    springForce: 0,
    damperForce: 0,
    antiRollForce: 0,
    bumpStopForce: 0,
    normalLoad: 0,
    contactPoint: { x: 0, y: 0, z: 0 },
    contactNormal: { x: 0, y: 1, z: 0 },
    surface: 'asphalt',
  }
}

function createInitialWheel(id: WheelId): WheelRuntimeState {
  return {
    id,
    steerAngle: 0,
    spinAngle: 0,
    angularVelocity: 0,
    suspension: createEmptySuspension(),
    tire: {
      slipRatio: 0,
      slipAngle: 0,
      longitudinalForce: 0,
      lateralForce: 0,
      rollingDrag: 0,
      combinedUtilization: 0,
      absActive: false,
    },
    driveTorque: 0,
    brakeTorque: 0,
    brakeTempC: AMBIENT_BRAKE_TEMP_C,
  }
}

export class VehicleController {
  readonly body: RAPIER.RigidBody
  private collider: RAPIER.Collider
  private spec: VehicleSpec
  driveMode: DriveMode = '4WD'
  gear: GearState = 'N'
  rpm: number
  steerRackAngle = 0
  distance = 0
  heading = 0
  pitch = 0
  roll = 0
  speed = 0
  longitudinalSpeed = 0
  lateralSpeed = 0
  readonly position = new Vector3()
  readonly previousPosition = new Vector3()
  readonly quaternion = new Quaternion()
  readonly previousQuaternion = new Quaternion()
  previousHeading = 0
  previousPitch = 0
  previousRoll = 0
  readonly wheels: Record<WheelId, WheelRuntimeState> = {
    fl: createInitialWheel('fl'),
    fr: createInitialWheel('fr'),
    rl: createInitialWheel('rl'),
    rr: createInitialWheel('rr'),
  }
  private lastInput: VehicleControlInput = {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    boost: false,
  }
  private absActiveAny = false
  private primarySurface: SurfaceKind = 'asphalt'
  private tempVecA = new Vector3()
  private tempVecB = new Vector3()
  private tempForward = new Vector3()
  private tempRight = new Vector3()
  private tempUp = new Vector3()
  private tempWheelFwd = new Vector3()
  private tempWheelRight = new Vector3()
  private tempNormal = new Vector3()
  private tempQuat = new Quaternion()

  constructor(
    private readonly world: RAPIER.World,
    presetId: VehiclePresetId = 'utility',
    spawnX = 0,
    spawnY = 1,
    spawnZ = 0,
    spawnHeading = 0,
  ) {
    this.spec = getVehicleSpec(presetId)
    this.rpm = this.spec.idleRpm
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(spawnX, spawnY, spawnZ)
        .setLinearDamping(0.05)
        .setAngularDamping(0.45)
        .setCcdEnabled(true),
    )
    this.collider = this.createChassisCollider()
    this.setHeadingRotation(spawnHeading, 0, 0)
    this.position.set(spawnX, spawnY, spawnZ)
    this.previousPosition.copy(this.position)
    this.previousQuaternion.copy(this.quaternion)
    this.heading = this.previousHeading = spawnHeading
  }

  private createChassisCollider(): RAPIER.Collider {
    const ext = this.spec.chassisHalfExtents
    const desc = RAPIER.ColliderDesc.roundCuboid(
      ext.x,
      ext.y,
      ext.z,
      this.spec.chassisCornerRadius,
    )
      .setTranslation(this.spec.cgOffset.x, CHASSIS_COLLIDER_OFFSET_Y, this.spec.cgOffset.z)
      .setMass(this.spec.massKg)
      .setFriction(0.32)
      .setRestitution(0.04)
    return this.world.createCollider(desc, this.body)
  }

  get presetId(): VehiclePresetId {
    return this.spec.id
  }

  get currentSpec(): VehicleSpec {
    return this.spec
  }

  setPreset(presetId: VehiclePresetId) {
    if (presetId === this.spec.id) return
    this.spec = getVehicleSpec(presetId)
    this.world.removeCollider(this.collider, true)
    this.collider = this.createChassisCollider()
    this.rpm = Math.min(this.spec.redlineRpm, Math.max(this.spec.idleRpm, this.rpm))
  }

  setDriveMode(mode: DriveMode) {
    this.driveMode = mode
  }

  cycleDriveMode(): DriveMode {
    const order: DriveMode[] = ['2WD', '4WD', '4L']
    const next = order[(order.indexOf(this.driveMode) + 1) % order.length]
    this.driveMode = next
    return next
  }

  private setHeadingRotation(heading: number, pitch: number, roll: number) {
    const qYaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -heading)
    const qPitch = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch)
    const qRoll = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll)
    this.quaternion.copy(qYaw).multiply(qPitch).multiply(qRoll).normalize()
    this.body.setRotation(
      { x: this.quaternion.x, y: this.quaternion.y, z: this.quaternion.z, w: this.quaternion.w },
      true,
    )
  }

  private syncBasisFromBody() {
    const r = this.body.rotation()
    this.quaternion.set(r.x, r.y, r.z, r.w).normalize()
    this.tempForward.set(0, 0, -1).applyQuaternion(this.quaternion)
    this.tempRight.set(1, 0, 0).applyQuaternion(this.quaternion)
    this.tempUp.set(0, 1, 0).applyQuaternion(this.quaternion)
    const flatLen = Math.hypot(this.tempForward.x, this.tempForward.z)
    if (flatLen > 1e-4) {
      this.heading = Math.atan2(this.tempForward.x, -this.tempForward.z)
    }
    this.pitch = Math.asin(Math.max(-1, Math.min(1, this.tempForward.y)))
    this.roll = Math.atan2(-this.tempRight.y, this.tempUp.y)
  }

  getChassisClearance(): number {
    return BODY_RIDE_HEIGHT
  }

  private castWheelRay(wheelSpec: WheelSpec): SuspensionHit {
    const hpLocal = this.tempVecA.set(
      wheelSpec.hardpoint.x,
      wheelSpec.hardpoint.y + RAY_ORIGIN_LIFT,
      wheelSpec.hardpoint.z,
    )
    const origin = hpLocal.applyQuaternion(this.quaternion).add(this.position)
    const dir = this.tempVecB.copy(this.tempUp).negate().normalize()
    const maxDist = RAY_ORIGIN_LIFT + wheelSpec.restLength + wheelSpec.radius
    const ray = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z },
    )
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxDist,
      true,
      undefined,
      undefined,
      undefined,
      this.body,
    )
    if (!hit || hit.normal.y < 0.35) {
      return {
        grounded: false,
        length: wheelSpec.restLength,
        contactPoint: { x: origin.x + dir.x * maxDist, y: origin.y + dir.y * maxDist, z: origin.z + dir.z * maxDist },
        contactNormal: { x: 0, y: 1, z: 0 },
        surface: "asphalt",
      }
    }
    const cx = origin.x + dir.x * hit.timeOfImpact
    const cy = origin.y + dir.y * hit.timeOfImpact
    const cz = origin.z + dir.z * hit.timeOfImpact
    const surface = classifySurfaceAt(cx, cz, cy)
    const speedFactor = Math.min(1, Math.abs(this.longitudinalSpeed) / 3.5)
    const microBump = sampleSurfaceMicroBump(cx, cz, surface) * speedFactor
    const rawLength = hit.timeOfImpact - RAY_ORIGIN_LIFT - wheelSpec.radius - microBump
    return {
      grounded: rawLength <= wheelSpec.maxDroop,
      length: Math.max(wheelSpec.restLength - wheelSpec.maxJounce, Math.min(wheelSpec.maxDroop, rawLength)),
      contactPoint: { x: cx, y: cy, z: cz },
      contactNormal: { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z },
      surface,
    }
  }

  private stepSuspensionSubstep(dt: number): Record<WheelId, SuspensionCornerState> {
    const t = this.body.translation()
    this.position.set(t.x, t.y, t.z)
    this.syncBasisFromBody()
    const hits = {} as Record<WheelId, SuspensionHit>
    const prevComp = {} as Record<WheelId, number>
    for (const wSpec of this.spec.wheels) {
      hits[wSpec.id] = this.castWheelRay(wSpec)
      prevComp[wSpec.id] = this.wheels[wSpec.id].suspension.compression
    }
    const solved = solveFourCornerSuspension(
      this.spec.wheels,
      hits,
      prevComp,
      this.spec.antiRollFront,
      this.spec.antiRollRear,
      this.spec.massKg,
      dt,
    )
    for (const wSpec of this.spec.wheels) {
      const state = solved[wSpec.id]
      this.wheels[wSpec.id].suspension = state
      if (!state.grounded || state.normalLoad <= 0) continue
      const impulse = state.normalLoad * dt
      const nx = state.contactNormal.x * 0.25 + this.tempUp.x * 0.75
      const ny = state.contactNormal.y * 0.25 + this.tempUp.y * 0.75
      const nz = state.contactNormal.z * 0.25 + this.tempUp.z * 0.75
      const normLen = Math.hypot(nx, ny, nz) || 1
      this.body.applyImpulseAtPoint(
        { x: (nx / normLen) * impulse, y: (ny / normLen) * impulse, z: (nz / normLen) * impulse },
        state.contactPoint,
        true,
      )
    }
    return solved
  }
}
