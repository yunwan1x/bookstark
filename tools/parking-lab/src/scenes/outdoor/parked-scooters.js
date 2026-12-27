import * as T from 'three'
import {cycleModel} from '../city/cycle-models.js'
import {cycleFinish} from '../city/cycle-finish.js'
import {scooter} from '../city/cycle-pose.js'
import {sceneUniforms} from '../highway/highway-environment.js'

const scale = .856
// Lateral position, yaw about +Y, enamel colour, plate atlas cell.
function rows(d) {
  if (d.w < 1.8) return [[false, [[0, 0, 0x9ac2b9, 17]]]]
  return [
    [false, [[0, .09, 0x9ac2b9, 17]]],
    [true, [[-.918, .12, 0xb14539, 28], [.918, -.12, 0xeae6da, 39]]]
  ]
}

// Project the tyre patches into the asphalt contact field. Both the
// physical scooter and the painted patch have the same local transform.
export function scooterContacts(c, d, ambient) {
  c.save()
  c.translate(d.x, d.z)
  c.rotate(d.yaw || 0)
  for (const [, slots] of rows(d)) for (const [x, yaw] of slots) {
    c.save()
    c.translate(x, 0)
    c.rotate(-yaw)
    c.scale(scale, scale)
    ambient(0, 0, .37, .83, .36)
    for (const z of [scooter.front, scooter.rear]) {
      ambient(0, z, .16, .21, .58)
      ambient(0, z, .072, .097, .94)
    }
    c.restore()
  }
  c.restore()
}

// Use the same parked frame, wheels, lights and printed plates as city
// traffic. Compact scooters fit the existing obstacles, even at the tips
// of the mirrors. A uniform scale keeps the rims round and tyres grounded.
export function buildScooter(d, group) {
  const root = new T.Group()
  root.position.set(d.x, 0, d.z)
  root.rotation.y = -(d.yaw || 0)
  const paint = cycleFinish()
  // The training lot has no live city probe. Use the finish's sky fallback.
  paint.bind(sceneUniforms())
  const mount = new T.Object3D()
  const base = new T.Color(0xf2eee3)
  for (const [sport, slots] of rows(d)) {
    const g = cycleModel(0xf2eee3, scooter, {parked: true, sport})
    const colours = new T.InstancedBufferAttribute(new Float32Array(slots.length * 4), 4)
    g.setAttribute('trafficState', colours)
    const mesh = new T.InstancedMesh(g, paint.material, slots.length)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = 'Parked scooters'
    mesh.userData.sensorLabel = d.name
    for (const [i, [x, yaw, ink, plate]] of slots.entries()) {
      const colour = new T.Color(ink)
      colours.setXYZW(i, plate, colour.r / base.r, colour.g / base.g, colour.b / base.b)
      mount.position.set(x, 0, 0)
      mount.rotation.y = yaw
      mount.scale.setScalar(scale)
      mount.updateMatrix()
      mesh.setMatrixAt(i, mount.matrix)
    }
    root.add(mesh)
  }
  group.add(root)
}
