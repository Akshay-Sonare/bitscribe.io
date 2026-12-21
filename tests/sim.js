// Loads the physics code straight out of a page, between its /* SIM START */ and /* SIM END */ markers,
// so the tests always check exactly what the browser runs.
const fs = require('fs');
const path = require('path');

function loadSim(page, { before = '', expose }) {
  const file = path.join(__dirname, '..', 'physics', page);
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(/\/\* SIM START \*\/([\s\S]*?)\/\* SIM END \*\//);
  if (!m) throw new Error(`${page} has no /* SIM START */ ... /* SIM END */ block`);
  return new Function(`${before}\n${m[1]}\nreturn {${expose}};`)();
}

module.exports = { loadSim };
