import * as T from 'three'

// Shared world lighting state synced every frame by render.js so exterior cars,
// cockpit leather/metal trim, steering wheel, and driver's hands all respond
// coherently to the exact same outdoor sunlight angle or B2 garage lighting.
export const worldLight = {
  outdoorEnv: {value: 0},
  // Warm golden-afternoon sun direction in world space (azimuth NE-E, ~36° elevation)
  sunDirW: {value: new T.Vector3(0.55, 0.58, -0.60).normalize()},
  // Car-local sun direction updated every frame from vehicle yaw
  sunDirLocal: {value: new T.Vector3(0.55, 0.58, -0.60).normalize()},
  // Ambient occlusion / alley enclosure factor (0 = open sunlit street, 1 = deep brick hutong)
  alleyShade: {value: 0},
}

export function syncWorldLight(outdoor, yaw = 0, hutong = false) {
  worldLight.outdoorEnv.value = outdoor ? 1 : 0
  worldLight.alleyShade.value = outdoor && hutong ? 0.65 : 0
  // Transform world sun vector into car-local frame (place() applies rotation.y = -yaw)
  // Inverse rotation is +yaw around Y: x' = x*cos(y) + z*sin(y), z' = -x*sin(y) + z*cos(y)
  const w = worldLight.sunDirW.value
  const c = Math.cos(yaw), s = Math.sin(yaw)
  worldLight.sunDirLocal.value.set(
    w.x * c + w.z * s,
    w.y,
    -w.x * s + w.z * c
  ).normalize()
}

// Build a physically-based PMREM environment cubemap from a lightweight analytic
// Rayleigh+Mie afternoon sky & sunlit ground sphere. Runs once on load (~10 ms)
// and gives every PBR MeshStandardMaterial/MeshPhysicalMaterial true sky IBL.
export function makeOutdoorPMREM(renderer) {
  const pmrem = new T.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const envScene = new T.Scene()
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: `varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 d;
      void main(){
        vec3 dir=normalize(d);
        float h=clamp(dir.y,0.,1.);
        vec3 zenith=vec3(.18,.44,.80);
        vec3 horizon=vec3(.82,.89,.95);
        vec3 sky=mix(horizon,zenith,pow(h,.52));
        vec3 sunDir=normalize(vec3(.55,.58,-.60));
        float sd=max(dot(dir,sunDir),0.);
        // Warm afternoon Mie aureole + bright solar disc for crisp PBR highlights
        sky+=vec3(1.,.91,.74)*(pow(sd,8.)*.35+pow(sd,90.)*1.4+smoothstep(.996,.9992,sd)*6.5);
        // Subtle sunlit horizon building warm bounce band
        float city=smoothstep(.18,0.,abs(dir.y-.04));
        sky=mix(sky,vec3(.68,.64,.58),city*.28);
        // Sunlit warm asphalt/concrete ground bounce below horizon
        vec3 gnd=mix(vec3(.24,.25,.25),vec3(.44,.42,.38),smoothstep(-.65,-.02,dir.y));
        vec3 col=mix(gnd,sky,smoothstep(-.05,.04,dir.y));
        gl_FragColor=vec4(col,1.);
      }`
  })
  const dome = new T.Mesh(new T.SphereGeometry(20, 32, 16), skyMat)
  envScene.add(dome)
  const target = pmrem.fromScene(envScene, 0.02)
  dome.geometry.dispose()
  skyMat.dispose()
  pmrem.dispose()
  return target
}
