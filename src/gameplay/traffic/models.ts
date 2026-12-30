import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry,
  Float32BufferAttribute, Matrix4, Vector3, Euler, Quaternion,
} from 'three'
import type { VehicleKind } from './Traffic'

const rubber = 0x181b20, glass = 0x223746, trim = 0xbec3b5, ivory = 0xf7edd2
const red = 0xe03b25, amber = 0xffad28, teal = 0x147374, light = 0xfff4bf
const steel = 0x3a4345, paint = 0xfbfbf5

// Bake each model into one vertex-painted geometry. Local +Z is forward.
// Units are metres. The profile helper allows sloped windscreens and
// narrower roofs without relying on external model or texture downloads.
export function trafficModel(kind: VehicleKind) {
  const positions: number[] = [], colors: number[] = []
  const transform = new Matrix4(), v = new Vector3(), q = new Quaternion(), tint = new Color()
  const cube = new BoxGeometry(), cylinder = new CylinderGeometry(1,1,2,12)
  const rounded = new DodecahedronGeometry(0.5)
  function part(shape: BufferGeometry, color: number, x: number, y: number, z: number,
    w: number, h: number, l: number, pitch=0, roll=0, taper=1, shift=0) {
    transform.compose(new Vector3(x,y,z),q.setFromEuler(new Euler(pitch,0,roll)),new Vector3(w,h,l))
    const pos = shape.getAttribute('position'), index = shape.index
    tint.setHex(color)
    for (let i=0; i<(index?.count ?? pos.count); i++) {
      v.fromBufferAttribute(pos,index ? index.getX(i) : i)
      if (v.y > 0) {
        v.x *= taper
        v.z = v.z*taper + shift
      }
      v.applyMatrix4(transform)
      positions.push(v.x,v.y,v.z)
      colors.push(tint.r,tint.g,tint.b)
    }
  }
  const box = (color:number,x:number,y:number,z:number,w:number,h:number,l:number,pitch=0,roll=0) =>
    part(cube,color,x,y,z,w,h,l,pitch,roll)
  function wheel(x:number,z:number,r:number,thickness:number) {
    for (const [rad,width,color] of [[r,thickness,rubber],[r*0.61,thickness+0.024,trim],[r*0.39,thickness+0.032,steel],[r*0.2,thickness+0.04,trim]]) {
      part(cylinder,color,x,r,z,rad,width/2,rad,0,Math.PI/2)
    }
  }
  function nose(z:number,w:number,color:number) {
    box(steel,0,0.54,z,w,0.23,0.18)
    box(rubber,0,0.95,z,1.07,0.49,0.08)
    for (let i=0;i<4;i++) box(trim,0,0.77+i*0.115,z+0.05,1.04,0.038,0.04)
    box(red,0,0.55,z+0.1,0.46,0.14,0.025)
    box(color,0,1.32,z,w,0.14,0.08)
    for (const side of [-1,1]) {
      box(light,side*0.785,0.94,z,0.36,0.235,0.1)
      box(amber,side*0.97,1.13,z,0.13,0.08,0.1)
      box(rubber,side*(w/2+0.07),2.14,z-0.32,0.31,0.055,0.08)
      box(steel,side*(w/2+0.2),1.995,z-0.32,0.15,0.31,0.12)
      box(trim,side*0.74,0.595,z+0.09,0.64,0.055,0.05)
    }
  }
  if (kind === 'bus') {
    box(teal,0,1.11,0,2.2,1.35,7.46)
    part(cube,ivory,0,2.23,0,2.22,1.55,7.49,0,0,0.963)
    box(amber,0,1.36,0,2.235,0.13,7.5)
    box(ivory,0,0.69,0,2.22,0.075,7.47)
    box(glass,0,2.015,3.708,2.03,1.06,0.055,-0.085)
    box(teal,0,2.09,3.75,0.055,1.02,0.04,-0.085)
    box(teal,0,2.63,3.665,2.23,0.115,0.34)
    box(rubber,0,2.835,3.645,1.41,0.225,0.052)
    for (let i=-3;i<=3;i++) box(amber,i*0.145,2.835,3.674,0.098,0.09,0.02)
    box(glass,0,2.063,-3.717,1.89,0.85,0.06,0.09)
    box(rubber,0,0.466,-3.74,2.2,0.18,0.12)
    for (const side of [-1,1]) {
      for (let i=0;i<8;i++) {
        const z = -3.08 + i*0.88
        box(glass,side*1.1,2.068,z,0.044,0.86,0.787)
        box(0x537280,side*1.124,2.371,z,0.02,0.2,0.775)
        box(0xa14b35,side*1.126,2.0,z-0.32,0.02,0.56,0.089)
      }
      box(teal,side*1.08,2.77,0,0.055,0.14,7.31)
      box(steel,side*0.84,3.105,-0.45,0.06,0.18,5.14)
      wheel(side*0.988,2.43,0.456,0.31)
      wheel(side*0.988,-2.36,0.456,0.31)
      box(red,side*0.97,0.98,-3.75,0.16,0.4,0.072)
    }
    for (const [i,color] of [0xa45c35,0x635447,0x285b75,0x987939].entries()) {
      box(color,i%2 ? 0.36 : -0.36,3.21,-1.92+Math.floor(i/2)*1.06,0.65,0.4,0.97)
    }
    box(red,0,0.91,-3.748,0.47,0.155,0.05)
    nose(3.74,2.19,amber)
  } else if (kind === 'truck') {
    box(steel,0,0.73,0,1.9,0.62,6.05)
    box(0xbe392b,0,1.16,2.1,2.13,1.12,1.98)
    part(cube,0xc14130,0,2.11,2.105,2.13,1,1.98,0,0,0.94,-0.045)
    box(glass,0,2.119,3.05,1.98,0.777,0.061,-0.103)
    box(ivory,0,2.15,3.08,0.065,0.84,0.07,-0.103)
    box(0x1e646d,0,2.65,2.135,2.26,0.18,2.27)
    box(amber,0,2.785,2.08,2.16,0.09,2.08)
    box(0xa65932,0,1.515,-1.076,2.19,1.02,4.13)
    part(cube,0x336459,0,2.46,-1.076,2.24,1.02,4.17,0,0,0.86)
    box(rubber,0,0.56,-3.08,2.24,0.18,0.12)
    for (let i=0;i<6;i++) {
      box(0x4b3e32,0,1.56,-3.07+i*0.79,2.226,1.08,0.064)
      box(steel,0,2.986,-2.73+i*0.671,1.98,0.035,0.049)
    }
    for (const side of [-1,1]) {
      wheel(side*0.96,2.055,0.472,0.33)
      wheel(side*0.96,-1.31,0.472,0.33)
      wheel(side*0.96,-2.36,0.472,0.33)
      box(glass,side*1.038,2.116,2.15,0.077,0.715,1.43)
      box(amber,side*1.073,1.376,2.1,0.027,0.126,1.95)
      box(red,side*0.88,0.86,-3.11,0.34,0.15,0.09)
    }
    nose(3.1,2.13,amber)
  } else if (kind === 'car') {
    box(rubber,0,0.389,0,1.718,0.24,4.066)
    part(cube,paint,0,0.707,0,1.795,0.557,4.1,0,0,0.977)
    part(cube,glass,0,1.204,-0.211,1.72,0.548,2.928,0,0,0.746,-0.049)
    box(paint,0,1.5,-0.35,1.41,0.095,2.297)
    box(rubber,0,0.625,2.047,0.875,0.31,0.048)
    box(trim,0,0.771,2.08,0.91,0.04,0.03)
    for (const side of [-1,1]) {
      wheel(side*0.805,1.261,0.343,0.24)
      wheel(side*0.805,-1.29,0.343,0.24)
      box(paint,side*0.763,1.209,-0.37,0.082,0.597,0.112,0,side*0.35)
      box(paint,side*0.943,1.032,0.923,0.217,0.12,0.213)
      box(light,side*0.62,0.77,2.023,0.43,0.179,0.066)
      box(red,side*0.634,0.804,-2.027,0.419,0.21,0.063)
      box(rubber,side*0.892,0.51,0,0.029,0.083,1.754)
    }
    box(ivory,0,0.65,-2.041,0.469,0.139,0.055)
  } else {
    // Motorbike, fuel tank, fork and seated rider with a full-face helmet.
    for (const z of [-0.681,0.681]) wheel(0,z,0.335,0.164)
    box(steel,0,0.409,-0.295,0.162,0.138,0.853,-0.18)
    box(steel,0,0.55,0,0.468,0.444,0.552)
    box(0xc43728,0,0.797,0.23,0.452,0.342,0.668,-0.185)
    box(rubber,0,0.836,-0.38,0.381,0.155,0.745)
    box(red,0,0.821,-0.768,0.181,0.1,0.069)
    box(trim,0,1.097,0.433,0.816,0.06,0.06)
    box(light,0,0.934,0.586,0.25,0.207,0.172)
    for (const side of [-1,1]) {
      box(trim,side*0.12,0.655,0.558,0.052,0.763,0.052,-0.31)
      box(0x263442,side*0.224,0.794,0.003,0.187,0.194,0.51,0.309)
      box(0x263442,side*0.242,0.581,0.12,0.16,0.456,0.18,0.517)
      box(rubber,side*0.244,0.354,0.067,0.148,0.135,0.27)
      box(0xc88227,side*0.242,1.21,0.192,0.145,0.153,0.528,0.51)
      box(rubber,side*0.276,1.1,0.423,0.115,0.128,0.151)
    }
    part(cube,0xc0791f,0,1.125,-0.095,0.416,0.581,0.319,0.29,0,1.121)
    box(steel,0,1.173,-0.282,0.319,0.421,0.174,0.29)
    part(rounded,ivory,0,1.599,0.062,0.392,0.411,0.433)
    box(glass,0,1.61,0.218,0.32,0.159,0.132)
  }
  cube.dispose()
  rounded.dispose()
  cylinder.dispose()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  return geometry
}
