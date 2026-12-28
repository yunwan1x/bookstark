# Ordinary fictional-component QA bridge

Test-only adapter for an already validated production ZIP. It does not build
the game, import its entry, generate a map, open a real location, mutate the
original package, or stand in for product acceptance. Unrecognized package
anchors, production imports, globals or engine version fail closed.

## Static gate (no browser)

From this test directory use a normal authorized npm ci --ignore-scripts to
reproduce the parser dependencies, then run:

```sh
node --experimental-vm-modules engine-bridge.mjs --zip=/path/to/verified.zip --sha256=<verified-sha>
```

For a current lawful, explicitly chosen existing QA npm installation,
`--existing-tool-root=/path/to/parser` is permitted after confirming identical
pinned versions; not an automatic lookup. The parser lock records the actual public-registry metadata from the existing QA install.
A fresh npm ci from this lock has not been exercised; the observed runs used the existing exact parser versions.

The bridge is generated in memory from the authentic ZIP. It selects genuine
Three r187, actual renderer, original object namespace and matrix-staging
token, and original separate actor constructor namespace. Only the original
live-camera Matrix4 constructor reference is replaced by its independently
verified class alias; no camera is allocated to infer the type. Original
engine shader extension worldFinish is the actual declared ESM import, never
stubbed. Explicit browser-global set plus original imported bindings is
audited using Acorn and eslint-scope. A deliberate missing-import variant must
fail. Actual ESM modules are linked without evaluation; this is NOT a Node
runtime compatibility check or browser validation. Only known QA role, phase,
exception class and QA/source line are reported, not raw exception strings.

## Verified neutral browser smoke

The neutral host passed a real unchanged-package A/A test on ZIP SHA256
13563121e6c72128aa4f479d8bb9a179a5f4bb49908a3f05366a3686a12de8f7.
One Chromium 152.0.7977.0 process (verified ELF SHA in package.json),
Playwright/core 1.62.1, two fresh browser contexts and six 480x320 PNGs
(first/stable/reentry in each context). The complete raw RGBA and PNG at every
corresponding phase were exact; each phase drew two batches / 36 triangles.
Actual atlas readiness changed from 0 to 1 and the image changed accordingly;
each stable/reentry pair was exact. 402 allowed HTTP responses, zero observed
errors or denied requests, two actual context closures and zero remaining
owned or active Chromium processes. Actual result SHA256:
f65bc1fe0528e52a4ea261080d9c9e0061cf3eaf15407542ee38a62b44ee5774.
The old project README documented Playwright 1.58.2; the observed QA runtime
was 1.62.1. Parser npm ci does not reproduce the separate browser runtime.
The explicit-fixture extension preserves the neutral success path and its
static result; it does not claim a repeated neutral browser run or cold GPU
driver cache. Serve only the generated in-memory bridge and
actual linked JS members plus specifically required generic assets with exact
bytes, correct MIME and strict same-origin path allowlist. Do not execute
game.js, import data/map/placement assets, use any location menu, or inject
browser-global stubs. Forbid unexpected network and record aggregate response
codes/roles and bounded diagnostics only.

Minimal synthetic neutral component uses packed venueScene, venueWalker,
streetMaterials, contactTexture. Real loadCitySurfaces(T), cityFinish supply
original atlas/shader behavior. Use a plain fictional local box and floor
with actual kit and material: no owner eligibility flag, real coordinate or
business fixture. Browser ES module imports bridge T, Renderer; ordinary
venue-walk.js, community-street.js, atmosphere.js, city-surfaces.js. Allocate
new Renderer({antialias:true,powerPreference:'high-performance'}), set actual
documented renderer profile/fixed viewport, build the existing component
through public functions, then real renderer.render(v.scene,v.camera) or
original walker.look API. Observe true renderer.getContext(), getError(),
readPixels, canvas PNG, renderer.info.render.calls/triangles, real atlas-ready
uniform, and elapsed phase times. Capture genuine first render then explicitly
observable stable atlas-ready render, then normal dispose/re-entry. Emit only
anonymous component PNG and aggregate draw/byte/resource counts. No map or
private scene data. Synthetic fixture tests the host, not catalogue coverage.

Negative controls: missing original shader binding refused statically; unknown
added free binding or illicit module path fail before launch; real missing
allowed generic asset rejects host acceptance (no shortcuts). Browser import
failure reports known role/stage/exception class/QA line. Do not invent absent
browser globals or attempt alternate evaluation. Preserve old failures.
Require real unchanged-package A/A cold/stable/re-entry tests, actual WebGL
shader, no unexplained errors, resource close, strict phase comparisons or
explicit HOLD. No inference of whole-game speed/FPS/heap nor old Soup outcome.

After independent host review, future ordinary anonymous room cases may use
actual packed buildingRoom, suiteInfo/suitePlan, furnishSuite, real separate
actor factory, and qa-auto/furnished-room.mjs Native precheck. Keep each task's
eligibility/business and original-before/candidate-after acceptance separate.

## Executable smoke runner

The runner defaults to static only. For the independently verified current ZIP
and browser binary, supply their exact SHA and version (example CLI arguments):

    node --experimental-vm-modules renderer-smoke.mjs --zip=/path/to/verified.zip \
      --sha256=<package-sha256> --atlas-sha256=<atlas-sha256> \
      --playwright-version=1.62.1 --chromium=/path/to/verified-elf \
      --chromium-sha256=0144b4a0f456005a8185bb6a4629e909c8dd1f162b557364aaf5f1b12d4c1dc6 \
      --chromium-version=152.0.7977.0

Optional explicit existing parser/Playwright tools may be selected via
--existing-tool-root and --playwright-tool-root. The pinned parser lock is from
public npm source; the separately installed Playwright 1.62.1/core and actual
browser ELF are verified by version, metadata/bytes SHA and capabilities at
execution. This is not a claim that parser npm ci installs that browser stack.
Browser setup remains a separate authorized provisioning step. The observed
prior Chromium 152.0.7977.0 belongs to the identical ELF SHA; the runner checks
actual browser.version() on launch and fails closed if different.

Only after independent review and explicit browser authorization add
--browser --sole-browser-permit=confirmed --out=/new/evidence-directory . Use a new output directory; never
overwrite prior evidence. Default neutral browser mode launches once, opens two fresh contexts in that
browser, captures first/stable/reentry for each, and closes everything.
It records actual atlas readiness and associated visible change, exact
same-phase full RGBA/PNG, actual draw counters, owned dispose events, context
release, immutable packet/member bytes, and server/network counts. This does
not measure sampler quality, whole-game timing, hardware FPS or uncached GPU
driver performance.

The sole permit is an explicit per-run request, not automatic authorization: a live browser-process inventory must be clear before launch, every observed active Chromium must be a descendant of this runner, and owned process identities must be absent after close. The smoke asserts the true stock geometry and 1 floor + 2 actual box instances, 2 real submitted draw batches / 36 triangles, projected color evidence of both boxes, and valid PNG IHDR dimensions; it checks the separate actor namespace API only, never actor rendering. Raw image base64 cannot enter error results.

## Explicit anonymous fixture: original A verified

The default, absent --task-id, keeps the original neutral fixture, 480x320,
atlas-only allowlist and two-context A/A control. The explicit, fixed
--task-id=anonymous-soup-original-A selects one fixed, reviewed QA client
hash, exact immutable package/bridge and linked module graph, 1040x720 viewport,
one context, 17 ordered synthetic-only phases and six generic assets plus exact
style.css. There is no arbitrary path/asset/entry option. Unknown task,
unexpected import, changed package/client or asset bytes, CSS external URL,
unknown network, unrecognized phase/output or oversized PNG fails closed.
The route-corrected client is original-A test-only source, not a product implementation. Its known local deterministic QA random hook is not introduced
by the host; no UUID sequence repair or replay is implemented by the host.

This explicit fixture also uses the separately installed Pillow
13.0.0 for independent bounded PNG decode/vertical orientation/SHA and
normal/hidden change counts. The static gate checks that version. The npm
parser lock does not install Python/Pillow or the browser runtime. Browser mode
still requires separate root approval and the existing explicit sole permit.
Verified corrected original A (same ZIP SHA as above): the test-only route
client SHA256 b974c5bcfdf96a15ca21a543e26c2bb01dc31d84e91656b63807ae9eaf409884
and configuration SHA256 c639558983e95d7ef8b55305f37a974c35809c6172e1daee0f91fddca4f279ff
ran in one Chromium process and one fresh context. Actual scope was three
positive and two negative anonymous recipe fixtures; 255 ordinary walking
steps with positive verified clearances; 17 real 1040x720 PNGs (11 ordinary,
6 visibility diagnostics), six exact restores, six original inventory/price
checks with no transaction, real WebGL2 4x AA, original actor and prop assets,
207 allowed HTTP responses, zero observed errors or denied requests and zero
remaining browser-process holders. Full PNG decode and readPixels SHA matched
all seventeen frames. The actual result SHA256 is
d10cf1ce469654b4643a074ce8883cf85221c7e3d63ded404ba4bc6348aa2c92.
Earlier original-entry/route HOLD receipts remain historical evidence. This
test proves this scoped original A and shared host behavior, not a product
change, candidate B, all 270 eligible rooms, or marketplace publication.
The fixture registry intentionally requires the reviewed package/client/asset
hashes; a different package or new fixture needs an independently reviewed
explicit registry update, not automatic allowlist widening.
