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

  private stepTireForces(
    input: VehicleControlInput,
    altitudeM: number,
    dt: number,
  ) {
    const lin = this.body.linvel()
    const ang = this.body.angvel()
    this.longitudinalSpeed =
      lin.x * this.tempForward.x + lin.y * this.tempForward.y + lin.z * this.tempForward.z
    this.lateralSpeed =
      lin.x * this.tempRight.x + lin.y * this.tempRight.y + lin.z * this.tempRight.z
    this.speed = this.longitudinalSpeed

    const steerLimit = maxSteerAngleAtSpeed(
      this.longitudinalSpeed,
      this.spec.maxSteerAngle,
      this.spec.steerSpeedFalloff,
    )
    this.steerRackAngle = stepSteeringRack(
      this.steerRackAngle,
      input.steer,
      steerLimit,
      this.spec.steerRate,
      this.spec.steerReturnRate,
      dt,
      this.longitudinalSpeed,
    )
    const assistedSteer = applyCounterSteerAssist(
      this.steerRackAngle,
      this.lateralSpeed,
      this.longitudinalSpeed,
      this.spec.maxSteerAngle,
      this.spec.counterSteerGain,
    )
    const ackermann = computeAckermannAngles(
      assistedSteer,
      this.spec.wheelbase,
      this.spec.trackWidth,
    )
    this.wheels.fl.steerAngle = ackermann.left
    this.wheels.fr.steerAngle = ackermann.right
    this.wheels.rl.steerAngle = 0
    this.wheels.rr.steerAngle = 0

    const reverseIntent = Boolean(input.reverse) && this.longitudinalSpeed < 0.8 && input.throttle < 0.05
    const drivenAvgOmega =
      this.driveMode === "2WD"
        ? (this.wheels.rl.angularVelocity + this.wheels.rr.angularVelocity) * 0.5
        : (this.wheels.fl.angularVelocity +
            this.wheels.fr.angularVelocity +
            this.wheels.rl.angularVelocity +
            this.wheels.rr.angularVelocity) *
          0.25

    const activeThrottle = reverseIntent ? Math.max(input.brake, 0.72) : input.throttle * (input.boost ? 1.0 : 0.84)
    const activeBrake = reverseIntent ? input.throttle : input.brake
    this.gear = selectNextGear(
      this.gear,
      this.rpm,
      this.longitudinalSpeed,
      activeThrottle,
      reverseIntent,
      input.boost,
      this.spec,
    )
    const rpmState = computeEngineRpm(
      drivenAvgOmega,
      this.gear,
      this.driveMode,
      activeThrottle,
      this.rpm,
      dt,
      this.spec,
    )
    this.rpm = rpmState.rpm
    const altFactor = altitudePowerFactor(altitudeM)
    const engineTorque = computeEngineTorque(this.rpm, activeThrottle, altFactor, this.spec)
    const wheelTorques = distributeDrivetrainTorque(
      engineTorque,
      this.gear,
      this.driveMode,
      {
        fl: this.wheels.fl.angularVelocity,
        fr: this.wheels.fr.angularVelocity,
        rl: this.wheels.rl.angularVelocity,
        rr: this.wheels.rr.angularVelocity,
      },
      this.spec,
    )

    this.absActiveAny = false
    const surfaceCounts = new Map<SurfaceKind, number>()
    for (const wSpec of this.spec.wheels) {
      const wheel = this.wheels[wSpec.id]
      const susp = wheel.suspension
      wheel.driveTorque = wheelTorques[wSpec.id]
      if (!susp.grounded || susp.normalLoad <= 0) {
        wheel.brakeTorque = activeBrake * this.spec.maxBrakeTorqueNm * 0.5
        const net = wheel.driveTorque - Math.sign(wheel.angularVelocity) * wheel.brakeTorque
        wheel.angularVelocity = Math.max(-140, Math.min(140, wheel.angularVelocity + (net / wSpec.inertia) * dt))
        wheel.spinAngle += wheel.angularVelocity * dt
        wheel.tire = {
          slipRatio: 0,
          slipAngle: 0,
          longitudinalForce: 0,
          lateralForce: 0,
          rollingDrag: 0,
          combinedUtilization: 0,
          absActive: false,
        }
        wheel.brakeTempC = stepBrakeTemperature(wheel.brakeTempC, 0, wheel.angularVelocity, this.longitudinalSpeed, dt, this.spec)
        continue
      }

      surfaceCounts.set(susp.surface, (surfaceCounts.get(susp.surface) ?? 0) + 1)
      const surfaceProps = getSurfaceProperties(susp.surface)
      const rx = susp.contactPoint.x - this.position.x
      const ry = susp.contactPoint.y - this.position.y
      const rz = susp.contactPoint.z - this.position.z
      const vwx = lin.x + (ang.y * rz - ang.z * ry)
      const vwy = lin.y + (ang.z * rx - ang.x * rz)
      const vwz = lin.z + (ang.x * ry - ang.y * rx)

      this.tempNormal.set(susp.contactNormal.x, susp.contactNormal.y, susp.contactNormal.z).normalize()
      this.tempQuat.setFromAxisAngle(this.tempNormal, -wheel.steerAngle)
      this.tempWheelFwd.copy(this.tempForward).applyQuaternion(this.tempQuat)
      const projFwd = this.tempWheelFwd.dot(this.tempNormal)
      this.tempWheelFwd.addScaledVector(this.tempNormal, -projFwd).normalize()
      this.tempWheelRight.crossVectors(this.tempWheelFwd, this.tempNormal).normalize()

      const vLong = vwx * this.tempWheelFwd.x + vwy * this.tempWheelFwd.y + vwz * this.tempWheelFwd.z
      const vLat = vwx * this.tempWheelRight.x + vwy * this.tempWheelRight.y + vwz * this.tempWheelRight.z

      const friction = effectiveSurfaceFriction(
        susp.normalLoad,
        surfaceProps,
        this.spec.tireLoadSensitivity,
        this.spec.tireLoadRefN,
      )
      const maxTire = friction.muPeak * susp.normalLoad
      const rollingOmega = vLong / wSpec.radius
      const initialSlip = computeSlipRatio(wheel.angularVelocity, wSpec.radius, vLong)
      const brakeRes = computeWheelBrakeTorque(
        wSpec.axle,
        activeBrake,
        input.handbrake,
        initialSlip,
        this.longitudinalSpeed,
        wheel.brakeTempC,
        this.spec,
      )
      wheel.brakeTorque = brakeRes.torqueNm
      if (brakeRes.absActive) this.absActiveAny = true
      wheel.brakeTempC = stepBrakeTemperature(
        wheel.brakeTempC,
        wheel.brakeTorque,
        wheel.angularVelocity,
        this.longitudinalSpeed,
        dt,
        this.spec,
      )

      // Quasi-static wheel-road torque balance prevents explicit-Euler slip oscillation.
      const rollingDrag = computeRollingResistance(susp.normalLoad, vLong, surfaceProps)
      const isBraking = activeBrake > 0.05 || (input.handbrake && wSpec.axle === "rear")
      const brakeSign = Math.abs(vLong) > 0.08 ? Math.sign(vLong) : Math.sign(wheel.angularVelocity)
      const demandedLongForce = isBraking && activeThrottle < 0.05
        ? -brakeSign * (wheel.brakeTorque / wSpec.radius)
        : (wheel.driveTorque - brakeSign * wheel.brakeTorque * 0.5) / wSpec.radius
      // Wheel spin grows smoothly when demanded force approaches or exceeds surface grip.
      const demandRatio = Math.max(-1.6, Math.min(1.6, demandedLongForce / Math.max(120, maxTire)))
      const targetSlip = Math.abs(demandRatio) <= 0.85
        ? demandRatio * surfaceProps.optimalSlipRatio * 0.72
        : Math.sign(demandRatio) * (
            surfaceProps.optimalSlipRatio * 0.72 +
            (Math.abs(demandRatio) - 0.85) * 0.95
          )
      const targetOmega = rollingOmega + (targetSlip * Math.max(Math.abs(vLong), 1.4)) / wSpec.radius
      const spinBlend = Math.min(1, dt * (isBraking && input.handbrake ? 22 : 18))
      wheel.angularVelocity = Math.max(
        -140,
        Math.min(140, wheel.angularVelocity + (targetOmega - wheel.angularVelocity) * spinBlend),
      )
      if (isBraking && Math.abs(vLong) < 0.25 && input.handbrake && wSpec.axle === "rear") {
        wheel.angularVelocity = 0
      }
      wheel.spinAngle += wheel.angularVelocity * dt

      const slipRatio = computeSlipRatio(wheel.angularVelocity, wSpec.radius, vLong)
      const slipAngle = computeSlipAngle(vLat, vLong)
      const pacejkaFx = computeLongitudinalForce(
        targetSlip,
        susp.normalLoad,
        friction.muPeak,
        friction.muSlide,
        surfaceProps,
        this.spec.tirePacejkaLongB,
        this.spec.tirePacejkaLongC,
      )
      // Keep demanded force continuous below peak grip; use Pacejka curve past peak.
      const rawFx = Math.abs(demandedLongForce) <= maxTire * 0.88 ? demandedLongForce : pacejkaFx
      const rawFy = computeLateralForce(
        slipAngle,
        susp.normalLoad,
        friction.muPeak,
        friction.muSlide,
        surfaceProps,
        this.spec.tirePacejkaLatB,
        this.spec.tirePacejkaLatC,
      )
      const combined = applyFrictionEllipse(rawFx, rawFy, maxTire, maxTire * 1.04)

      // Low-speed lateral damping stops idle micro-drift on cambered roads.
      const latDamp = Math.abs(vLong) < 1.2 && Math.abs(vLat) < 0.8 ? -vLat * susp.normalLoad * 0.18 : 0
      const appliedFx = combined.longitudinalForce + rollingDrag
      const appliedFy = combined.lateralForce + latDamp
      const forcePoint = {
        x: susp.contactPoint.x,
        y: susp.contactPoint.y * 0.62 + this.position.y * 0.38,
        z: susp.contactPoint.z,
      }
      this.body.applyImpulseAtPoint(
        {
          x: (this.tempWheelFwd.x * appliedFx + this.tempWheelRight.x * appliedFy) * dt,
          y: (this.tempWheelFwd.y * appliedFx + this.tempWheelRight.y * appliedFy) * dt,
          z: (this.tempWheelFwd.z * appliedFx + this.tempWheelRight.z * appliedFy) * dt,
        },
        forcePoint,
        true,
      )
      wheel.tire = {
        slipRatio,
        slipAngle,
        longitudinalForce: appliedFx,
        lateralForce: appliedFy,
        rollingDrag,
        combinedUtilization: combined.utilization,
        absActive: brakeRes.absActive,
      }
    }
    let topSurface: SurfaceKind = this.primarySurface
    let topCount = 0
    for (const [kind, count] of surfaceCounts) {
      if (count > topCount) {
        topCount = count
        topSurface = kind
      }
    }
    this.primarySurface = topSurface

    const aero = computeAeroForces(
      this.longitudinalSpeed,
      altitudeM,
      this.spec.aeroDragArea,
      this.spec.aeroDownforceCoeff,
    )
    this.body.applyImpulse(
      {
        x: -this.tempForward.x * aero.dragN * dt,
        y: -aero.downforceN * dt,
        z: -this.tempForward.z * aero.dragN * dt,
      },
      true,
    )
  }

  private applyHillHoldAndStability(input: VehicleControlInput, dt: number) {
    const groundedCount = WHEEL_IDS.reduce(
      (count, id) => count + (this.wheels[id].suspension.grounded ? 1 : 0),
      0,
    )
    if (groundedCount < 2) return
    const lin = this.body.linvel()
    const horizontalSpeed = Math.hypot(lin.x, lin.z)
    const holding =
      input.handbrake ||
      (input.brake > 0.25 && input.throttle < 0.05 && !input.reverse) ||
      (input.throttle < 0.04 && input.brake < 0.04 && Math.abs(this.longitudinalSpeed) < 0.35)
    if (holding && horizontalSpeed < 0.55) {
      const damping = Math.max(0, 1 - dt * 16)
      this.body.setLinvel({ x: lin.x * damping, y: lin.y, z: lin.z * damping }, true)
      const ang = this.body.angvel()
      this.body.setAngvel({ x: ang.x * 0.88, y: ang.y * 0.82, z: ang.z * 0.88 }, true)
      for (const id of WHEEL_IDS) this.wheels[id].angularVelocity *= damping
    }
    // Gentle anti-rollover guard keeps high-CG utility body fun and recoverable on ledges.
    const tilt = Math.hypot(this.roll, this.pitch * 0.7)
    if (tilt > 0.92) {
      const strength = Math.min(1, (tilt - 0.92) * 3.5) * this.spec.massKg * 14 * dt
      this.body.applyTorqueImpulse(
        {
          x: (this.tempForward.z * -this.roll - this.tempRight.x * this.pitch) * strength * 0.3,
          y: 0,
          z: (this.tempForward.x * this.roll - this.tempRight.z * this.pitch) * strength * 0.3,
        },
        true,
      )
    }
  }

  step(input: VehicleControlInput, fixedStepDt: number) {
    this.lastInput = input
    this.previousPosition.copy(this.position)
    this.previousQuaternion.copy(this.quaternion)
    this.previousHeading = this.heading
    this.previousPitch = this.pitch
    this.previousRoll = this.roll
    const subDt = fixedStepDt / VEHICLE_SUBSTEPS
    this.world.timestep = subDt
    for (let i = 0; i < VEHICLE_SUBSTEPS; i++) {
      this.stepSuspensionSubstep(subDt)
      this.stepTireForces(input, DATUM_METRES + this.position.y, subDt)
      this.applyHillHoldAndStability(input, subDt)
      this.world.step()
      const p = this.body.translation()
      this.position.set(p.x, p.y, p.z)
      this.syncBasisFromBody()
    }
    this.distance += Math.hypot(
      this.position.x - this.previousPosition.x,
      this.position.z - this.previousPosition.z,
    )
  }

  recoverUpright(extraLift = 0.65) {
    this.body.setTranslation(
      { x: this.position.x, y: this.position.y + extraLift, z: this.position.z },
      true,
    )
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    this.setHeadingRotation(this.heading, 0, 0)
    this.pitch = this.previousPitch = 0
    this.roll = this.previousRoll = 0
    this.previousQuaternion.copy(this.quaternion)
    this.position.y += extraLift
    this.previousPosition.copy(this.position)
  }

  restore(pose: Partial<VehiclePoseSnapshot> & { x: number; y: number; z: number; heading: number; distance?: number }) {
    if (pose.presetId) this.setPreset(pose.presetId)
    if (pose.driveMode) this.driveMode = pose.driveMode
    this.body.setTranslation({ x: pose.x, y: pose.y, z: pose.z }, true)
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    const pitch = pose.pitch ?? 0
    const roll = pose.roll ?? 0
    this.setHeadingRotation(pose.heading, pitch, roll)
    this.position.set(pose.x, pose.y, pose.z)
    this.previousPosition.copy(this.position)
    this.previousQuaternion.copy(this.quaternion)
    this.heading = this.previousHeading = pose.heading
    this.pitch = this.previousPitch = pitch
    this.roll = this.previousRoll = roll
    this.speed = this.longitudinalSpeed = this.lateralSpeed = 0
    this.distance = pose.distance ?? 0
    this.gear = "N"
    this.rpm = this.spec.idleRpm
    this.steerRackAngle = 0
    for (const id of WHEEL_IDS) {
      const wheel = this.wheels[id]
      wheel.angularVelocity = 0
      wheel.steerAngle = 0
      wheel.suspension = createEmptySuspension()
      wheel.brakeTempC = AMBIENT_BRAKE_TEMP_C
    }
  }

  snapshot(): VehiclePoseSnapshot {
    return {
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
      qx: this.quaternion.x,
      qy: this.quaternion.y,
      qz: this.quaternion.z,
      qw: this.quaternion.w,
      heading: this.heading,
      pitch: this.pitch,
      roll: this.roll,
      speed: this.speed,
      distance: this.distance,
      driveMode: this.driveMode,
      presetId: this.spec.id,
    }
  }

  telemetry(): VehicleTelemetry {
    const wheels = WHEEL_IDS.map((id) => this.wheels[id])
    const maxSlip = wheels.reduce(
      (max, w) => Math.max(max, w.tire.combinedUtilization),
      0,
    )
    const grounded = wheels.filter((w) => w.suspension.grounded)
    const averageGrip = grounded.length
      ? grounded.reduce((sum, w) => sum + getSurfaceProperties(w.suspension.surface).muPeak, 0) / grounded.length
      : 0
    const maxTemp = wheels.reduce((max, w) => Math.max(max, w.brakeTempC), AMBIENT_BRAKE_TEMP_C)
    const altitudeM = DATUM_METRES + this.position.y
    return {
      speedMs: this.speed,
      speedKmh: Math.abs(this.speed) * 3.6,
      longitudinalSpeed: this.longitudinalSpeed,
      lateralSpeed: this.lateralSpeed,
      rpm: this.rpm,
      gear: this.gear,
      driveMode: this.driveMode,
      surface: this.primarySurface,
      throttle: this.lastInput.throttle,
      brake: this.lastInput.brake,
      handbrake: this.lastInput.handbrake,
      steerAngle: this.steerRackAngle,
      absActive: this.absActiveAny,
      brakeTempC: maxTemp,
      altitudeM,
      airDensityRatio: airDensityRatio(altitudeM),
      pitchDeg: (this.pitch * 180) / Math.PI,
      rollDeg: (this.roll * 180) / Math.PI,
      gradePercent: Math.tan(this.pitch) * 100,
      maxSlip,
      averageGrip,
      wheels,
    }
  }
}
