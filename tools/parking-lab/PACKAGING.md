# Parking Lab web package layout

The 5.20.3 distribution separates the web application from its assets.
Building the ZIP writes local files only.

## Source and responsibility

Paths below refer to modules under `src/`. Both builds use the same modules,
textures, voice cues and styles. The split entry and chunk grouping are maintained in
`src/preview-main.mjs` and `scripts/preview-chunks.mjs`. Run `npm ci` before building.

| Package boundary | Existing sources / responsibility |
| --- | --- |
| App shell and composition | template.html, main.js: page elements, scene and account-independent state wiring |
| Drive and practice core | driving-input.js, motor.js, physics.js, training.js, practice.js: control, stepping and scoring |
| Vehicles and equipment | cars.js, drivers.js, mod-mesh.js, cabin3d.js and per-vehicle optics/lights/wipers: data/geometry and equipment behavior on the selected baseline |
| Scenes | layout.js, garage.js, outdoor-layout.js, scenes/highway and scenes/city with shared car models, road materials and optics |
| Seated driver | driver/ handles seated poses with arms at rest, pedal contacts, cameras and the B2 exercise. Visibility uses parkingBody. |
| On foot | walk/ handles voluntary exit, rig pose, camera, collision, luggage, the lift and return. The selected model key uses parkingDriver. |
| UI and persistence | fleet.js, scene-picker.js, marks.js, quick-steer.js, drivers.js and the existing storage writes: views, event binding and unchanged key/value contracts |
| Vendor | the repository's exact Three.js 0.185.1 source with MIT license; GLTFLoader and all application entry/chunk modules resolve to the same engine URL |

Composition can depend on the domains, not the reverse. Scenes and vehicle
appearance are not new owners of scoring or saved state. Split an existing
cohesive graph (including optional scene chunks where suitable); do not run
a separate bundler with a second Three copy for each feature. Keep behavior
parity, camera frame timing, physics and old saved keys. A per-vehicle control
missing from the source baseline is not added in this packaging change.

## Build and distribution

1. Normal/default offline single-file output still comes from build.mjs.
   Keep its existing command, output and SHA contract unchanged.
2. Run the split build producer against a pinned source checkout, with its
   recorded Node 24.24.0, esbuild 0.25.12 and sharp 0.35.6 versions, to stage
   an entry, locally addressed assets, and a frozen inventory (the version and
   dependency lock matter for reproducible bytes). The inventory is the single
   input for local preview and this ZIP. Preview can reuse verified read-only
   identical objects; the staging directory given to the packer must expose
   actual regular input files, not external symlinks or preview routing.
   A frozen shared preview may instead pass --reuse-assets-from pointing to
   its read-only object root. Only inventory records explicitly marked reused
   qualify; the packer verifies their bytes and puts all of them in the ZIP.
3. Package with the standard-library script, with no dependency install or
   server access. Use tool.json, its matching packaging/ATTRIBUTION.md and the
   repository's Three.js LICENSE. The 5.20.3 notices include the Rocketbox and
   Avatar Studio MIT texts, Ma Shan Zheng OFL 1.1 and credits for the CC0 street and texture sources.
   The offline page embeds these notices and the binary models.
   Each of the 37 shared scene models has the role `city-model` and a `data-city-src`
   path with SHA-256 integrity. The city and highway spurs request their own subsets on demand.
   The two compressed driver GLBs use the separate role `driver-model`
   and `data-driver-model` selector. The shared loader checks the same
   integrity attribute. Showing a seated driver or entering walk mode requests
   the selected GLB. Boarding reuses an existing cabin actor or transfers
   the walker and its decoded textures after the door closes. Hiding the seated
   driver avoids the cockpit request. Switching models releases prior resources.
   Earlier releases retain their original digests.
   The market title, permissions and entry stay fixed with this refactor. Names/path relationships
   in the generated web assets stay as emitted by the producer. Never
   hand-edit a staged chunk or derive a second asset manifest from UI heuristics.

From a clean source checkout, run in tools/parking-lab after preparing those
pinned development tools. Use an existing directory outside tracked source for
the final ZIP:

    ESBUILD=./node_modules/.bin/esbuild node build.mjs --preview current
    manifest=.parking-preview-v3/current.manifest.json
    sha=$(sha256sum "$manifest" | cut -d' ' -f1)
    python3 pack-split-release.py --root .parking-preview-v3 --entry current.html \
      --inventory "$manifest" --inventory-sha "$sha" --source-root ../.. \
      --tool-json tool.json --attribution packaging/ATTRIBUTION.md \
      --three-mit ../../static/vendor/three/0.185.1/LICENSE --out /path/to/dist/parking-lab-5.20.3.zip

A reviewer can replay a sparse frozen candidate instead using its source-pinned
inventory and optional read-only reuse root. In either case the package stores
every actual runtime member, never an installation-specific URL.

Typical generated files:

    parking-lab-split.zip
      index.html                      # DOM and small loader
      tool.json                       # same entry, identity metadata & permissions
      ATTRIBUTION.md                  # verified notice for this metadata version
      licenses/three-MIT.txt          # exact pinned vendor license
      assets/
        content-addressed stylesheet, vendor engine, app entry and feature chunks
        content-addressed textures, packed vehicle meshes and the city coach MP3

The voice cue sheet is inline JSON. The single file also contains the encoded
recording. The split build loads one local MP3 with a pinned integrity value
on the first city lesson or voice activation. Check that mute, pause and exit
stop playback and that visual cues still work if audio cannot be decoded.

Source roles belong in the inventory, grouped by responsibility, even when
the bundler flattens output filenames into assets/. The file graph can have
any reasonable number of feature chunks; the packer rejects a single
business JS bundle. The inventory includes original Git commit/tree and
patch SHA, engine version, entry SHA/size, and each member's path/size/SHA
plus role and known imports. The optional domain field records logical
ownership (also accepted as groups); imports use archive-root relative names. The script preserves
URL hierarchy, verifies independent asset hashes and reachable paths, refuses
unresolved bare vendor imports or outside static locations, and produces a
deterministic ZIP with a read-back inventory and SHA on standard output.
Paths, staging caches, toolchains and development dependencies do not enter
the archive. Keep ZIPs, caches and test artifacts outside source control.

Before shipping, check the public market history and select an unused version.
The packaging script does not upload or mutate any market state.

If a build changes package topology or residency (e.g. lazy loading), the
producer should record that in its graph and the independent reviewer should
validate the actual runtime. A bare installer compatible path is not proof of
successful loading. For an isolated upgrade trial only, specify --version
with a separate version; the tool ID stays that of the existing isolated
installation. No live publication is inferred from a local ZIP.

## Acceptance; keep the two kinds of offline separate

A fast (target at most 120 seconds) development gate validates exact graph and
resource hashes, split/public-path rules, program initialization and at least
one manoeuvre using the production-shaped preview. The slower independent
acceptance uses the real market path in an **isolated** BookStark work area:

1. Install the prior exact single-page tool; capture its tool ID, displayed
   metadata, selected vehicle and real preference data from that install.
   Update that same isolated tool with the split ZIP and a new trial version.
   Test both independent-origin and supported fallback runtime, using the
   actual CSS/ESM/MIME, parent/sandbox paths and platform CSP. Verify launch,
   reload, traffic/garage transition, and all three vehicles with previously
   available controls, with representative desktop/mobile captures.
2. Disconnect external Internet but leave the installed workspace's real
   service reachable. Test cold launch and route changes. This proves
   local-resource completeness, not independence from the workspace.
3. Separately warm in the genuine runtime, then take the workspace offline
   and test a reload and first visit to other vehicle/scene branches.
   Capture cache eligibility, requests/errors and any failure. If the tested
   responses are private/no-cache and default warming rejects them, this
   mode stays unverified or fails. Dynamic ESM imports do not automatically
   go through the offline fetch bridge. Do not intercept or fake successful
   requests, alter cache protection or server settings, inject a Service
   Worker, or relabel a local HTTP preview as a market install.
4. If the published workflow's required modes cannot be retained, the new
   split ZIP is local/held and the existing standalone default remains the
   fallback. Do not overwrite the existing release or change saved state to
   make the split appear successful.
