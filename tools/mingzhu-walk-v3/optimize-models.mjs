import { createRequire } from 'node:module';
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { resolve, join as pathJoin } from 'node:path';
import { gunzipSync } from 'node:zlib';

const [dependencyPath, source, previous, output] = process.argv.slice(2);
const require = createRequire(pathJoin(resolve(dependencyPath), 'package.json'));
const { NodeIO, Logger } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { dedup, join, weld, simplify, meshopt } = require('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = require('meshoptimizer');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});

const chapel = JSON.parse(await readFile(pathJoin(previous, 'chapel.json'), 'utf8'));
const files = [
  ['chapel', await io.readBinary(gunzipSync(Buffer.from(chapel, 'base64')))],
  ...await Promise.all([
    'car-sedan', 'car-suv', 'car-sport', 'street-props',
  ].map(async (name) => [name, await io.read(pathJoin(source, name + '.glb'))])),
];

for (const [name, document] of files) {
  document.setLogger(new Logger(Logger.Verbosity.WARN));
  if (name.startsWith('car-')) {
    // The brake caliper stays fixed to the steering knuckle while the rim turns.
    for (const wheel of document.getRoot().listNodes().filter(node => /^wheel_[fr][lr]$/.test(node.getName()))) {
      const spin = document.createNode(wheel.getName() + '_spin');
      for (const child of wheel.listChildren()) {
        if (!child.getName().endsWith('_caliper')) spin.addChild(child);
      }
      wheel.addChild(spin);
    }
    // Keep the authored body/chassis in one draw call. Mark the removable
    // roof, pillars and seals before meshopt reorders the vertices.
    if(name!=='car-sport')for(const node of document.getRoot().listNodes()){
      const removable=/^(antenna_fin|upper_seal|lower_seal|window_posts|windscreen_pillar|rear_pillar|roof_panel|cabin_glass)/.test(node.getName());
      // The two-door coupe drops the middle shut line and one handle on
      // each side. Blender exports the three door seams per side in order.
      const trim=/^door_seam\.00[14]$|^handle_-?1_-0\.15$/.test(node.getName());
      for(const primitive of node.getMesh()?.listPrimitives()??[]){
        if(!/^car_(paint|glass|chrome|trim)$/.test(primitive.getMaterial()?.getName()))continue;
        const bits=new Uint8Array(primitive.getAttribute('POSITION').getCount()).fill(trim?2:+removable);
        primitive.setAttribute('_CANOPY',document.createAccessor().setType('SCALAR').setArray(bits).setBuffer(document.getRoot().listBuffers()[0]));
      }
    }
    await document.transform(join({
      filter: node => !node.getName().endsWith('_caliper'),
    }));
  }
  await document.transform(dedup(), weld());
  if (name === 'chapel') {
    await document.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.48, error: 0.0015, lockBorder: true }));
  }
  await document.transform(meshopt({
    // Filtered normals keep the new wheel openings and panel edges compact.
    encoder: MeshoptEncoder, level: name === 'chapel' || name.startsWith('car-') ? 'high' : 'medium',
    quantizePosition: name === 'chapel' ? 13 : 14, quantizeNormal: 8,
  }));
  const buffer = await io.writeBinary(document);
  await writeFile(pathJoin(output, 'assets', name + '.glb'), buffer);
  console.log(name, buffer.length);
}

const decoder = require.resolve('meshoptimizer/meshopt_decoder.module.js');
await copyFile(decoder, pathJoin(output, 'meshopt.js'));
await copyFile(pathJoin(resolve(decoder, '..'), 'LICENSE.md'), pathJoin(output, 'MESHOPT-LICENSE.txt'));
