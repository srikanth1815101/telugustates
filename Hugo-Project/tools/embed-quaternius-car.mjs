// Recreate the incorporated CC0 car module from the Galsen-Life conversion
// of Quaternius NormalCar1. Supply clando1.glb as an argument; the upstream
// source and license are documented in static/assets/QUATERNIUS-CAR-CREDITS.txt.
// The upstream GLB uses zero-alpha MASK materials; make them opaque for Three.
import { NodeIO } from '@gltf-transform/core';
import { writeFile } from 'node:fs/promises';
if (!process.argv[2]) throw new Error('Usage: node Hugo-Project/tools/embed-quaternius-car.mjs /path/to/clando1.glb');
const io = new NodeIO();
const doc = await io.read(process.argv[2]);
for (const material of doc.getRoot().listMaterials()) {
  const color = material.getBaseColorFactor();
  color[3] = 1;
  material.setBaseColorFactor(color);
  material.setAlphaMode('OPAQUE');
}
const binary = await io.writeBinary(doc);
const header = '// Quaternius NormalCar1, CC0. Converted by Galsen-Life; opaque material fix. See assets/QUATERNIUS-CAR-CREDITS.txt.\n';
await writeFile('Hugo-Project/static/js/quaternius-car.js', header + 'export default "' + Buffer.from(binary).toString('base64') + '";\n');
console.log('Embedded car:', binary.length, 'bytes. Update its SHA-256 in assets/LICENSES.json if changed.');
