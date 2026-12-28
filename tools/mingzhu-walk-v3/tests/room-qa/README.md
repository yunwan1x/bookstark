# Ordinary fictional-component QA bridge (draft)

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
pinned versions; not an automatic lookup. This draft lock records the actual
public-registry metadata from the existing QA install. A normal npm ci for
this draft has not yet run.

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

## First independent browser smoke (future; not run)

One approved unchanged package, never a previously failed venue fixture.
Reuse the official tests/qa_stroll.mjs lifecycle (loopback-only temporary
server, one Playwright Chromium launch, finally close browser/context/server)
The old project README documents Playwright 1.58.2; this draft instead locks its actual available Playwright/core 1.62.1 and separately supplied Chromium SHA/version in package.json. Parser npm ci does not reproduce that browser runtime. Serve only the generated in-memory bridge and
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
overwrite prior evidence. Browser mode launches once, opens two fresh contexts
in that browser, captures first/stable/reentry for each, and closes everything.
It validates actual shader atlas effect and exact same-phase full RGBA/PNG,
actual draw counters, owned dispose events, forced context release, immutable
packet/member bytes, and server/network counts. No full game timing or product
eligibility claim follows. The initial implementation is static-only until
that future real independent browser run actually succeeds.

The sole permit is an explicit per-run request, not automatic authorization: a live browser-process inventory must be clear before launch, every observed active Chromium must be a descendant of this runner, and owned process identities must be absent after close. The smoke asserts the true stock geometry and 1 floor + 2 actual box instances, 2 real submitted draw batches / 36 triangles, projected color evidence of both boxes, and valid PNG IHDR dimensions; it checks the separate actor namespace API only, never actor rendering. Raw image base64 cannot enter error results.
