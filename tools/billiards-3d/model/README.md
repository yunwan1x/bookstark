# Ruolan model

The optional Blender prototype is no longer tracked. The released game and
browser checkpoints do not load the character. To experiment locally with
`web/opponent-rig.js`, generate `web/assets/ruolan.glb` as described below.
The generated file is ignored by Git and excluded from game packages.

Build with Blender 4.5 from the CC0 MakeHuman sources at commit
`a8bc2d54ff0ac92e78ff71431b1023eda42bf482`. Place these files from the
repository's `makehuman/data/` directory in a working directory.

| Local name | Source path |
| --- | --- |
| `body.obj` | `3dobjs/base.obj` |
| `face.target` | `targets/macrodetails/asian-female-young.target` |
| `body.target` | `targets/macrodetails/universal-female-young-averagemuscle-averageweight.target` |
| `rig.json` | `rigs/default.mhskel` |
| `weights.json` | `rigs/default_weights.mhw` |

From `source/tools/billiards-3d`:

```sh
blender -b --python model/build_opponent.py -- /path/to/inputs web/assets/ruolan.glb
```

The MakeHuman asset license is included alongside the model. The packaged
glTF loader and its geometry utilities come from Three.js r170 and use the
existing Three.js license.

## Photo-based appearance

The v1.0.7 model uses a registered diffuse face texture. Pass the texture
as the third argument when rebuilding the model. `project_face.py` registers the portrait to the existing sculpt using
its eyes, nose, mouth and jaw as landmarks. Install Python packages NumPy,
Pillow and SciPy before running the registration step.

```sh
python3 model/project_face.py /path/to/front-portrait.png /path/to/face-albedo.png
blender -b --python model/build_opponent.py -- /path/to/inputs /path/to/prototype.glb /path/to/face-albedo.png
```

The model uses the registered texture only on the front of the head. The
eyeballs, scalp, hair and animated skin remain separate 3D meshes. The
registered landmarks assume the portrait used for this model. Its reference,
registered texture and comparison renders are in
`artifacts/billiards-3d-realism/`.

## Profile-fit preview

The experimental head adds a smooth sagittal profile correction, a sculpted
hairline, and a `Blink` morph target. For the supplied two-panel reference,
the right panel is aligned to the neutral head by its brow, eye, nose, lip,
and chin positions.

```sh
python3 model/fit_profile.py /path/to/ruolan-reference-angles.png /path/to/profile.json
blender -b --python model/build_opponent.py -- /path/to/inputs /path/to/profile-preview.glb /path/to/face-albedo.png /path/to/profile.json
```

The reference views were generated as design guides. They are not calibrated
scan data. The fitted model and the runtime captures are in
`artifacts/billiards-3d-face-fit/`.

## Close-up eye and hair models

Pass a JSON detail profile after the silhouette data to use the continuous
eye surface, physical coat highlights, tapered strand geometry, and loose
hairline hairs. See `artifacts/billiards-3d-character-detail/detail.json` for
the preview settings. `--clean-lighting` helps remove illumination and
background color inherited from the portrait before the texture is baked.

```sh
python3 model/project_face.py /path/to/front-portrait.png /path/to/clean-albedo.png --clean-lighting
blender -b --python model/build_opponent.py -- /path/to/inputs /path/to/detail-preview.glb /path/to/clean-albedo.png /path/to/profile.json /path/to/detail.json
```

The scalp still casts the hair shadow. The real-time renderer excludes
individual fine strands from shadow-map writes and sampling to reduce
speckling when the camera moves.

## Recast a character from an original portrait

`recast_face.py` needs MediaPipe Tasks, NumPy, SciPy and Pillow. Pass the
Face Landmarker task bundle, a square orthographic render of the existing
head, a front-facing portrait, and an existing output directory. The baseline
camera should frame a 0.335 m square centered 1.545 m above the feet. The
tool writes the base-color atlas and a bounded 3D deformation field.

```sh
python3 model/recast_face.py /path/to/face_landmarker.task /path/to/baseline.png /path/to/portrait.png /path/to/output
blender -b --python model/build_opponent.py -- /path/to/inputs /path/to/recast.glb /path/to/output/face-albedo.png /path/to/profile.json /path/to/detail.json /path/to/output/face-fit-field.npz
```

Changing facial proportions this way also moves the eye meshes and all
eyelid shape-key positions. The detector's relative depth is used only for
small corrections. The existing 50-joint skeleton continues to drive
the pool stroke and the layered hair.
