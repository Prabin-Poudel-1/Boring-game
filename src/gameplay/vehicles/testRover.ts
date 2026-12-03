import { Mesh, type Group } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/** Original metre-scale utility body. Its ground origin and -Z nose match the test collider. */
export async function loadTestRover(): Promise<Group> {
  const url = `${import.meta.env.BASE_URL}assets/trail-scout.glb`
  const { scene } = await new GLTFLoader().loadAsync(url)
  scene.traverse((object) => {
    if (object instanceof Mesh) {
      object.castShadow = true
      object.receiveShadow = true
    }
  })
  return scene
}
