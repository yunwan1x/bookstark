import assert from 'node:assert/strict';
import { asphaltWeather, westFanhuaSurface, westFanhuaWear } from '../src/environment/atmosphere.js';
const {x,z,radius,fade}=westFanhuaSurface;
assert.equal(westFanhuaWear(x,z),1);
assert.equal(westFanhuaWear(x+radius-fade/2,z),.5);
assert.equal(westFanhuaWear(x,z-radius),0);
assert.equal(westFanhuaWear(x-400,z),0);
function compile(kind){
 const shader={uniforms:{},fragmentShader:'void main(){ vec4 tileSample=vec4(1.); #include <normal_fragment_maps> }'};
 const material={onBeforeCompile(){},customProgramCacheKey(){return kind}};
 asphaltWeather(material,kind);material.onBeforeCompile(shader,null);return shader.fragmentShader;
}
assert.match(compile('asphalt'),/westFanhuaBlend.*smoothstep\(82\.0, 116\.0/s);
assert.doesNotMatch(compile('pavers'),/westFanhuaBlend/);
console.log('Asphalt wear is localized and fades to zero; unaffected paving keeps its original shader.');
