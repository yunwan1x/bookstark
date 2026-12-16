// Screen-independent direct-light shaping for the one existing snooker bed.
export const SNOOKER_BED_MATERIAL = 'snooker_cloth_bed';
export const SNOOKER_SPOT_EPOCH = 'snooker_cloth_spot_r170_v2';
const CHUNK_EPOCH_FNV = 0xd8e6c4d1; // Three r170 lights_fragment_begin (5,518 chars)
const INCLUDE = '#include <lights_fragment_begin>';
const SPOT = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
const SCOPED_SPOT = `${SPOT}
  #if ( NUM_SPOT_LIGHTS == 1 ) && defined( USE_MAP )
    // UV.y is cloth width; shape only the existing direct spotlight's lateral spill.
    float bsClothEdge = smoothstep( 0.20, 0.47, abs( vMapUv.y - 0.5 ) );
    directLight.color *= 1.0 - 0.12 * bsClothEdge;
  #endif`;
const unique = (string, needle) => {
  const i = string.indexOf(needle);
  return i !== -1 && string.indexOf(needle, i + needle.length) === -1;
};
function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

export function attachSnookerClothSpot(THREE, material, mode) {
  if (mode !== 'snooker' || material?.name !== SNOOKER_BED_MATERIAL ||
      material.type !== 'MeshStandardMaterial' || !material.map ||
      material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
      material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) return false;

  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const standard = THREE.ShaderLib.standard.fragmentShader;
  if (THREE.REVISION !== '170' || typeof chunk !== 'string' || chunk.length !== 5518 ||
      fnv1a(chunk) !== CHUNK_EPOCH_FNV || !unique(chunk, SPOT) || !unique(standard, INCLUDE)) return false;

  const patched = chunk.replace(SPOT, SCOPED_SPOT);
  material.onBeforeCompile = (shader) => {
    // Leave the renderer's shared ShaderChunk completely untouched. This
    // material alone expands its own fenced copy of the known include.
    if (typeof shader.fragmentShader === 'string' && unique(shader.fragmentShader, INCLUDE)) {
      shader.fragmentShader = shader.fragmentShader.replace(INCLUDE, patched);
    }
  };
  material.customProgramCacheKey = () => SNOOKER_SPOT_EPOCH;
  return true;
}
