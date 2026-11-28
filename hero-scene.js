import * as THREE from './assets/vendor/three.module.min.js';

function createReflections(renderer, scene) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#112751');
  const panels = [
    { color: '#e6eeff', power: 4.8, size: [3, 7], place: [-3, 3, 3] },
    { color: '#1872ff', power: 6, size: [6, 2], place: [2, 3, -4] },
    { color: '#ff6500', power: 7, size: [1.2, 6], place: [4, -2, 2.5] },
    { color: '#b4cfff', power: 2.5, size: [5, .65], place: [-2, -2, 3] },
    { color: '#507dff', power: 3.5, size: [2, 5], place: [-3, .5, -3] },
  ];
  for (const { color, power, size, place } of panels) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(power),
      side: THREE.DoubleSide,
    }));
    panel.position.set(...place);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  }

  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(studio, .035);
  scene.environment = target.texture;
  generator.dispose();
  studio.traverse(object => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
  return target;
}

function makeBlade(width, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-1.8 * width, -.91);
  shape.bezierCurveTo(-1.65 * width, .08, -.94 * width, 1.06, .19 * width, 1.67);
  shape.lineTo(1.64 * width, .98);
  shape.lineTo(.47 * width, .64);
  shape.bezierCurveTo(-.37 * width, .35, -.81 * width, -.3, -.89 * width, -.69);
  shape.lineTo(.42 * width, -.46);
  shape.lineTo(1.55 * width, -1.53);
  shape.closePath();
  const blade = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: .105, bevelSize: .08, bevelSegments: 4, curveSegments: 20,
  });
  blade.center();
  return blade;
}

export function createHero(canvas, context, queueDraw, setAvailable) {
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x081b3e, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(37, 1, .1, 50);
  let reflectionTarget = createReflections(renderer, scene);
  scene.add(new THREE.HemisphereLight(0x93b9ff, 0x081b3e, 1.15));

  const sculpture = new THREE.Group();
  scene.add(sculpture);
  const metals = [
    new THREE.MeshStandardMaterial({ color: '#9dbbfa', metalness: .94, roughness: .18 }),
    new THREE.MeshStandardMaterial({ color: '#3572ed', metalness: .8, roughness: .25 }),
    new THREE.MeshStandardMaterial({ color: '#c9dafa', metalness: .82, roughness: .22 }),
  ];

  const pieces = [
    { at: [0, .3, .4], spin: [-.22, -.5, -.17], width: 1, depth: .34 },
    { at: [.46, -.6, -.39], spin: [.32, .49, 2.76], width: 1.08, depth: .23 },
    { at: [-.36, -.21, -.85], spin: [.61, -.52, -1.65], width: .9, depth: .17 },
  ];
  for (const [index, piece] of pieces.entries()) {
    const mesh = new THREE.Mesh(makeBlade(piece.width, piece.depth), metals[index]);
    mesh.position.set(...piece.at);
    mesh.rotation.set(...piece.spin);
    sculpture.add(mesh);
    piece.mesh = mesh;
  }

  const orange = new THREE.MeshBasicMaterial({ color: '#ff6500' });
  for (let index = 0; index < 5; index++) {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(.07, .7 - index * .075, .08), orange);
    marker.position.set(1.45 + index * .16, -1.25 - index * .06, -1.1);
    marker.rotation.z = -.44;
    sculpture.add(marker);
  }

  let width = 0;
  let height = 0;
  let available = true;
  let firstFrameAt;
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    available = false;
    setAvailable(false);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      reflectionTarget.dispose();
      reflectionTarget = createReflections(renderer, scene);
      available = true;
      queueDraw();
    } catch {
      setAvailable(false);
    }
  });

  return {
    render(scroll, pointerX, pointerY) {
      if (!available) return;
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }

      const now = performance.now();
      firstFrameAt ??= now;
      const intro = Math.max(0, 1 - (now - firstFrameAt) / 1400) ** 3;
      const compact = width < 800;
      camera.position.set(pointerX * .4, -pointerY * .28 + scroll * .56, (compact ? 8.9 : 7.7) - scroll * 1.15 + intro * .55);
      camera.lookAt(0, 0, 0);
      sculpture.position.set(compact ? .67 : camera.aspect * 1.35, compact ? .72 - scroll * .3 : -.02, 0);
      sculpture.scale.setScalar(compact ? Math.max(.62, Math.min(1.0, camera.aspect * 1.25)) : 1.15);
      sculpture.rotation.set(.15 - pointerY * .22 + scroll * .32, .22 + pointerX * .34 - scroll * .59 + intro * .38, -.07 + scroll * .32);
      for (const [index, piece] of pieces.entries()) {
        piece.mesh.position.z = piece.at[2] + scroll * (index - 1) * .75;
      }
      renderer.render(scene, camera);
      // The fallback covers the first render and any context loss.
      setAvailable(true);
      return intro > 0;
    },
  };
}
