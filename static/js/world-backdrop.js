import * as T from '../vendor/three/0.185.1/three.module.min.js';

// Layer 0 holds the village, layer 1 the walkers and their ground markers.
// Keep both colour and depth so a walker can pass behind a post or up a stair.
export function createBackdrop(renderer, scene, camera, moving) {
    const gl = renderer.getContext();
    const samples = Math.min(4, gl.getParameter(gl.SAMPLES));
    const target = new T.WebGLRenderTarget(1, 1, {
        colorSpace: T.SRGBColorSpace,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        samples,
        depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    });
    const copy = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
        uniforms: {
            village: {value: target.texture},
            surface: {value: target.depthTexture},
        },
        depthFunc: T.AlwaysDepth,
        vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `
            uniform sampler2D village;
            uniform highp sampler2D surface;
            void main(){
                ivec2 pixel = ivec2(gl_FragCoord.xy);
                gl_FragColor = texelFetch(village, pixel, 0);
                #include <colorspace_fragment>
                gl_FragDepth = texelFetch(surface, pixel, 0).r;
            }`,
    }));
    copy.name = 'village-backdrop';
    copy.frustumCulled = false;
    copy.renderOrder = -Infinity;
    copy.layers.set(1);
    scene.add(copy);
    for (const group of moving) group.traverse(node => node.layers.set(1));
    for (const node of scene.children) if (node.isLight) node.layers.enable(1);

    let dirty = true;
    function draw() {
        if (dirty) {
            target.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight);
            renderer.setRenderTarget(target);
            renderer.render(scene, camera);
            renderer.setRenderTarget(null);
            dirty = false;
        }
        const sky = scene.background;
        scene.background = null;
        camera.layers.set(1);
        renderer.render(scene, camera);
        camera.layers.set(0);
        scene.background = sky;
    }
    return {draw, invalidate() { dirty = true; }};
}
