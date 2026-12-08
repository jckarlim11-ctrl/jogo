import * as THREE from 'three';
import type { AABBCollider, MapBounds, MapId } from '../../types/game';
import type { ProceduralTextureSet } from '../textures';

export interface SkyLightingConfig {
  sunDir: THREE.Vector3;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  zenithColor: string;
  midSkyColor: string;
  horizonColor: string;
  fogColor: string;
  fogDensity: number;
}

export class MapBuilderContext {
  public readonly id: MapId;
  public readonly name: string;
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly worldMeshes: THREE.Object3D[] = [];
  public readonly spawnPoints: THREE.Vector3[] = [];
  public readonly patrolWaypoints: THREE.Vector3[] = [];
  public readonly coverPoints: THREE.Vector3[] = [];
  public readonly bounds: MapBounds;
  public readonly textures: ProceduralTextureSet;
  public readonly enableShadows: boolean;
  public fog: THREE.FogExp2;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  // Shared core materials created per map build & disposed cleanly
  public readonly darkConcreteMat: THREE.MeshStandardMaterial;
  public readonly concreteMat: THREE.MeshStandardMaterial;
  public readonly metalTrimMat: THREE.MeshStandardMaterial;
  public readonly steelDarkMat: THREE.MeshStandardMaterial;
  public readonly hazardYellowMat: THREE.MeshStandardMaterial;
  public readonly hazardStripeMat: THREE.MeshStandardMaterial;
  public readonly crateMat: THREE.MeshStandardMaterial;
  public readonly containerMats: THREE.MeshStandardMaterial[];
  public readonly glassDarkMat: THREE.MeshStandardMaterial;
  public readonly tireMat: THREE.MeshStandardMaterial;
  public readonly sandbagMat: THREE.MeshStandardMaterial;
  public readonly corrugatedMat: THREE.MeshStandardMaterial;
  public readonly rustMat: THREE.MeshStandardMaterial;

  constructor(
    id: MapId,
    name: string,
    bounds: MapBounds,
    textures: ProceduralTextureSet,
    enableShadows: boolean
  ) {
    this.id = id;
    this.name = name;
    this.bounds = bounds;
    this.textures = textures;
    this.enableShadows = enableShadows;
    this.fog = new THREE.FogExp2('#bfc9d1', 0.0085);

    this.darkConcreteMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#43484f',
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.88,
        metalness: 0.06,
      })
    );
    this.concreteMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.concrete,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: textures.concreteRoughness,
        aoMap: textures.concreteAo,
        aoMapIntensity: 0.65,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    this.metalTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#28303a', roughness: 0.38, metalness: 0.8 })
    );
    this.steelDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1b2026', roughness: 0.32, metalness: 0.86 })
    );
    this.hazardYellowMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.56, metalness: 0.16 })
    );
    this.hazardStripeMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.65, metalness: 0.15 })
    );
    this.crateMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.crate,
        normalMap: textures.crateNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.78,
        metalness: 0.1,
      })
    );
    this.containerMats = [
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.containerOlive,
          normalMap: textures.containerNormal,
          normalScale: new THREE.Vector2(1.0, 1.0),
          roughnessMap: textures.containerRoughness,
          roughness: 0.64,
          metalness: 0.45,
        })
      ),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.containerRust,
          normalMap: textures.containerNormal,
          normalScale: new THREE.Vector2(1.0, 1.0),
          roughnessMap: textures.containerRoughness,
          roughness: 0.68,
          metalness: 0.42,
        })
      ),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.containerSlate,
          normalMap: textures.containerNormal,
          normalScale: new THREE.Vector2(1.0, 1.0),
          roughnessMap: textures.containerRoughness,
          roughness: 0.6,
          metalness: 0.48,
        })
      ),
    ];
    this.glassDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1b2a36',
        roughness: 0.14,
        metalness: 0.84,
      })
    );
    this.tireMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.9, metalness: 0.04 })
    );
    this.sandbagMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#9c8663',
        normalMap: textures.sandNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    this.corrugatedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.corrugatedMetal,
        normalMap: textures.corrugatedNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.52,
        metalness: 0.64,
      })
    );
    this.rustMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.rustSteel,
        normalMap: textures.rustSteelNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: textures.rustSteelRoughness,
        roughness: 0.78,
        metalness: 0.48,
      })
    );
  }

  public trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    if (g.attributes.uv && !g.attributes.uv2) {
      g.setAttribute('uv2', g.attributes.uv);
    }
    this.disposables.push(g);
    return g;
  }

  public trackMat<T extends THREE.Material>(m: T): T {
    this.disposables.push(m);
    return m;
  }

  public addStaticMesh(obj: THREE.Object3D): void {
    this.group.add(obj);
    this.worldMeshes.push(obj);
  }

  public addColliderBox(
    centerX: number,
    centerY: number,
    centerZ: number,
    sizeX: number,
    sizeY: number,
    sizeZ: number,
    tag: string
  ): void {
    this.colliders.push({
      minX: centerX - sizeX / 2,
      maxX: centerX + sizeX / 2,
      minY: centerY - sizeY / 2,
      maxY: centerY + sizeY / 2,
      minZ: centerZ - sizeZ / 2,
      maxZ: centerZ + sizeZ / 2,
      tag,
    });
  }

  public registerObstacle(
    obj: THREE.Object3D,
    centerX: number,
    centerY: number,
    centerZ: number,
    sizeX: number,
    sizeY: number,
    sizeZ: number,
    tag: string
  ): void {
    this.addStaticMesh(obj);
    this.addColliderBox(centerX, centerY, centerZ, sizeX, sizeY, sizeZ, tag);
  }

  public setupSkyAndLighting(cfg: SkyLightingConfig): void {
    const sunDir = cfg.sunDir.clone().normalize();
    const skyGeo = this.trackGeo(new THREE.SphereGeometry(280, 32, 20));
    const skyMat = this.trackMat(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          sunDirection: { value: sunDir },
          zenithColor: { value: new THREE.Color(cfg.zenithColor) },
          midSkyColor: { value: new THREE.Color(cfg.midSkyColor) },
          horizonColor: { value: new THREE.Color(cfg.horizonColor) },
          sunColor: { value: new THREE.Color(cfg.sunColor) },
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          varying vec3 vWorldPos;
          uniform vec3 sunDirection;
          uniform vec3 zenithColor;
          uniform vec3 midSkyColor;
          uniform vec3 horizonColor;
          uniform vec3 sunColor;
          void main() {
            vec3 dir = normalize(vWorldPos);
            float h = clamp(dir.y, 0.0, 1.0);
            vec3 col = mix(horizonColor, midSkyColor, smoothstep(0.0, 0.28, h));
            col = mix(col, zenithColor, smoothstep(0.22, 0.85, h));
            float sunDot = max(dot(dir, normalize(sunDirection)), 0.0);
            col += sunColor * pow(sunDot, 16.0) * 0.3;
            col += sunColor * smoothstep(0.998, 0.9995, sunDot) * 1.45;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(skyMesh);
    this.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);

    const hemiLight = new THREE.HemisphereLight(cfg.hemiSky, cfg.hemiGround, cfg.hemiIntensity);
    hemiLight.position.set(0, 60, 0);
    this.group.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(cfg.sunColor, cfg.sunIntensity);
    sunLight.position.copy(sunDir).multiplyScalar(78);
    if (this.enableShadows) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 2048;
      sunLight.shadow.mapSize.height = 2048;
      sunLight.shadow.camera.near = 10;
      sunLight.shadow.camera.far = 165;
      const d = 50;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0004;
      sunLight.shadow.normalBias = 0.025;
    }
    this.group.add(sunLight);

    const rimLight = new THREE.DirectionalLight(cfg.rimColor, cfg.rimIntensity);
    rimLight.position.set(-sunDir.x * 55, 34, -sunDir.z * 55);
    this.group.add(rimLight);
  }

  public addGroundPlanes(
    outerMat: THREE.Material,
    innerMat: THREE.Material,
    innerW = 74,
    innerD = 78
  ): void {
    const outer = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(360, 360)), outerMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.02;
    outer.receiveShadow = true;
    this.addStaticMesh(outer);

    const inner = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(innerW, innerD)), innerMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0;
    inner.receiveShadow = true;
    this.addStaticMesh(inner);
  }

  public addBuilding(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    facadeMat: THREE.Material,
    tag = 'building'
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const plinth = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w + 0.4, 1.2, d + 0.4)),
      this.darkConcreteMat
    );
    plinth.position.y = 0.6;
    plinth.castShadow = this.enableShadows;
    plinth.receiveShadow = true;
    group.add(plinth);

    const body = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w, h - 1.2, d)),
      facadeMat
    );
    body.position.y = 1.2 + (h - 1.2) / 2;
    body.castShadow = this.enableShadows;
    body.receiveShadow = true;
    group.add(body);

    const parapet = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w + 0.35, 0.55, d + 0.35)),
      this.darkConcreteMat
    );
    parapet.position.y = h + 0.27;
    parapet.castShadow = this.enableShadows;
    parapet.receiveShadow = true;
    group.add(parapet);

    const hvac = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(Math.min(w * 0.35, 2.8), 1.1, Math.min(d * 0.35, 2.4))),
      this.metalTrimMat
    );
    hvac.position.set(w * 0.15, h + 0.9, -d * 0.12);
    hvac.castShadow = this.enableShadows;
    group.add(hvac);

    const mast = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.06, 0.1, 3.4, 8)),
      this.metalTrimMat
    );
    mast.position.set(-w * 0.25, h + 1.9, d * 0.2);
    group.add(mast);

    this.registerObstacle(group, x, h / 2, z, w + 0.3, h, d + 0.3, tag);
  }

  public addContainer(
    x: number,
    z: number,
    rotY: number,
    variant: 0 | 1 | 2,
    elevatedY = 0
  ): void {
    const length = 6.2;
    const height = 2.65;
    const width = 2.45;
    const group = new THREE.Group();
    group.position.set(x, elevatedY, z);
    group.rotation.y = rotY;

    const hull = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(width, height, length)),
      this.containerMats[variant]
    );
    hull.position.y = height / 2;
    hull.castShadow = this.enableShadows;
    hull.receiveShadow = true;
    group.add(hull);

    const topRail = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(width + 0.08, 0.14, length + 0.08)),
      this.metalTrimMat
    );
    topRail.position.y = height - 0.06;
    group.add(topRail);

    const botRail = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(width + 0.08, 0.14, length + 0.08)),
      this.metalTrimMat
    );
    botRail.position.y = 0.07;
    group.add(botRail);

    for (const bx of [-0.45, 0.45]) {
      const bar = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.035, 0.035, height - 0.3, 6)),
        this.steelDarkMat
      );
      bar.position.set(bx, height / 2, length / 2 + 0.03);
      group.add(bar);
    }

    const isRotated = Math.abs(Math.sin(rotY)) > 0.7;
    const boundW = isRotated ? length : width;
    const boundD = isRotated ? width : length;
    this.registerObstacle(
      group,
      x,
      elevatedY + height / 2,
      z,
      boundW,
      height,
      boundD,
      'container'
    );
  }

  public addMilitaryCrate(x: number, y: number, z: number, size = 1.35, rotY = 0): void {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotY;

    const body = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(size, size, size)), this.crateMat);
    body.position.y = size / 2;
    body.castShadow = this.enableShadows;
    body.receiveShadow = true;
    group.add(body);

    const lid = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(size + 0.08, 0.14, size + 0.08)),
      this.steelDarkMat
    );
    lid.position.y = size - 0.05;
    lid.castShadow = this.enableShadows;
    group.add(lid);

    const skid = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(size + 0.04, 0.1, size + 0.04)),
      this.steelDarkMat
    );
    skid.position.y = 0.05;
    group.add(skid);

    const latch = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.24, 0.18, 0.08)),
      this.hazardYellowMat
    );
    latch.position.set(0, size * 0.72, size / 2 + 0.03);
    group.add(latch);

    this.registerObstacle(group, x, y + size / 2, z, size + 0.08, size, size + 0.08, 'crate');
  }

  public addConcreteWall(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    withWarningStripe = false,
    wallMat?: THREE.Material
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const footing = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w + 0.16, 0.25, d + 0.16)),
      this.darkConcreteMat
    );
    footing.position.y = 0.125;
    footing.receiveShadow = true;
    group.add(footing);

    const wall = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w, h, d)),
      wallMat ?? this.concreteMat
    );
    wall.position.y = h / 2;
    wall.castShadow = this.enableShadows;
    wall.receiveShadow = true;
    group.add(wall);

    const cap = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w + 0.1, 0.14, d + 0.1)),
      this.darkConcreteMat
    );
    cap.position.y = h + 0.05;
    group.add(cap);

    if (withWarningStripe) {
      const stripe = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(w + 0.02, 0.16, d + 0.02)),
        this.hazardYellowMat
      );
      stripe.position.y = 0.65;
      group.add(stripe);
    }

    this.registerObstacle(group, x, h / 2, z, w + 0.1, h, d + 0.1, 'wall');
  }

  public addRuinedWall(x: number, z: number, length: number, rotY = 0): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    const thickness = 0.65;

    const base = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(length, 1.05, thickness)),
      this.concreteMat
    );
    base.position.y = 0.525;
    base.castShadow = this.enableShadows;
    base.receiveShadow = true;
    group.add(base);

    const pierL = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(length * 0.28, 1.3, thickness)),
      this.concreteMat
    );
    pierL.position.set(-length * 0.34, 1.65, 0);
    pierL.castShadow = this.enableShadows;
    group.add(pierL);

    const pierR = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(length * 0.24, 0.95, thickness)),
      this.concreteMat
    );
    pierR.position.set(length * 0.35, 1.48, 0);
    pierR.castShadow = this.enableShadows;
    group.add(pierR);

    // Exposed twisted rebar rods
    for (const rx of [-length * 0.28, -length * 0.18, length * 0.28]) {
      const rebar = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6)),
        this.rustMat
      );
      rebar.position.set(rx, 2.35, 0);
      rebar.rotation.z = rx < 0 ? 0.22 : -0.26;
      group.add(rebar);
    }

    // Rubble chunks at base
    for (let i = 0; i < 4; i++) {
      const chunk = new THREE.Mesh(
        this.trackGeo(new THREE.DodecahedronGeometry(0.28 + (i % 2) * 0.1, 0)),
        this.darkConcreteMat
      );
      chunk.position.set((i - 1.5) * (length * 0.22), 0.16, (i % 2 === 0 ? 1 : -1) * 0.55);
      chunk.rotation.set(i * 0.5, i * 0.9, 0.3);
      group.add(chunk);
    }

    const isRotated = Math.abs(Math.sin(rotY)) > 0.7;
    this.registerObstacle(
      group,
      x,
      1.1,
      z,
      isRotated ? thickness + 0.45 : length,
      2.2,
      isRotated ? length : thickness + 0.45,
      'ruined-wall'
    );
  }

  public addAbandonedCar(
    x: number,
    z: number,
    rotY: number,
    paintHex = '#5b3a2e',
    burned = false
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: burned ? '#2b2b2e' : paintHex,
        roughness: burned ? 0.9 : 0.68,
        metalness: burned ? 0.2 : 0.45,
      })
    );

    const chassis = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.85, 0.58, 4.15)), bodyMat);
    chassis.position.y = 0.55;
    chassis.castShadow = this.enableShadows;
    chassis.receiveShadow = true;
    group.add(chassis);

    const cabin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.62, 0.56, 2.05)), bodyMat);
    cabin.position.set(0, 1.1, -0.15);
    cabin.castShadow = this.enableShadows;
    group.add(cabin);

    const windshield = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.52, 0.44, 2.1)),
      this.glassDarkMat
    );
    windshield.position.set(0, 1.08, -0.15);
    group.add(windshield);

    const bumperF = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.9, 0.22, 0.16)),
      this.steelDarkMat
    );
    bumperF.position.set(0, 0.42, 2.1);
    const bumperR = bumperF.clone();
    bumperR.position.z = -2.1;
    group.add(bumperF, bumperR);

    const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12));
    for (const [wx, wz] of [
      [-0.92, 1.32],
      [0.92, 1.32],
      [-0.92, -1.32],
      [0.92, -1.32],
    ]) {
      const wheel = new THREE.Mesh(wheelGeo, this.tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.36, wz);
      wheel.castShadow = this.enableShadows;
      group.add(wheel);
    }

    const isRotated = Math.abs(Math.sin(rotY)) > 0.7;
    this.registerObstacle(
      group,
      x,
      0.78,
      z,
      isRotated ? 4.2 : 1.95,
      1.55,
      isRotated ? 1.95 : 4.2,
      'car'
    );
  }

  public addMilitaryTruck(x: number, z: number, rotY: number, sandTone = false): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const armorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: sandTone ? '#b2976c' : '#3d4a36',
        roughness: 0.72,
        metalness: 0.24,
      })
    );
    const tarpMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: sandTone ? '#9e845c' : '#2e3829',
        roughness: 0.9,
        metalness: 0.04,
      })
    );

    const frame = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.1, 0.45, 5.1)),
      this.steelDarkMat
    );
    frame.position.y = 0.65;
    group.add(frame);

    const cab = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.05, 1.15, 1.65)), armorMat);
    cab.position.set(0, 1.4, 1.55);
    cab.castShadow = this.enableShadows;
    cab.receiveShadow = true;
    group.add(cab);

    const hood = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.9, 0.62, 1.1)), armorMat);
    hood.position.set(0, 1.14, 2.25);
    hood.castShadow = this.enableShadows;
    group.add(hood);

    const windshield = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.82, 0.48, 0.1)),
      this.glassDarkMat
    );
    windshield.position.set(0, 1.62, 2.38);
    group.add(windshield);

    const bed = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.15, 1.35, 3.1)), tarpMat);
    bed.position.set(0, 1.52, -0.85);
    bed.castShadow = this.enableShadows;
    bed.receiveShadow = true;
    group.add(bed);

    const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 12));
    for (const [wx, wz] of [
      [-1.02, 1.8],
      [1.02, 1.8],
      [-1.02, -0.5],
      [1.02, -0.5],
      [-1.02, -1.85],
      [1.02, -1.85],
    ]) {
      const wheel = new THREE.Mesh(wheelGeo, this.tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.48, wz);
      wheel.castShadow = this.enableShadows;
      group.add(wheel);
    }

    const isRotated = Math.abs(Math.sin(rotY)) > 0.7;
    this.registerObstacle(
      group,
      x,
      1.15,
      z,
      isRotated ? 5.3 : 2.25,
      2.3,
      isRotated ? 2.25 : 5.3,
      'truck'
    );
  }

  public addWatchtower(x: number, z: number, height = 6.2, desertTone = false): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const frameMat = desertTone ? this.rustMat : this.metalTrimMat;
    const deckMat = desertTone
      ? this.trackMat(new THREE.MeshStandardMaterial({ map: this.textures.desertConcrete, roughness: 0.85 }))
      : this.darkConcreteMat;

    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.24, height, 0.24));
    for (const [lx, lz] of [
      [-1.15, -1.15],
      [1.15, -1.15],
      [-1.15, 1.15],
      [1.15, 1.15],
    ]) {
      const leg = new THREE.Mesh(legGeo, frameMat);
      leg.position.set(lx, height / 2, lz);
      leg.castShadow = this.enableShadows;
      group.add(leg);
    }

    // Cross bracing struts
    const braceGeo = this.trackGeo(new THREE.BoxGeometry(2.45, 0.14, 0.14));
    for (const by of [height * 0.35, height * 0.7]) {
      const b1 = new THREE.Mesh(braceGeo, frameMat);
      b1.position.set(0, by, 1.15);
      const b2 = b1.clone();
      b2.position.z = -1.15;
      group.add(b1, b2);
    }

    // Mid platform & upper enclosed guard cab
    const deck = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.1, 0.25, 3.1)), deckMat);
    deck.position.y = height;
    deck.castShadow = this.enableShadows;
    deck.receiveShadow = true;
    group.add(deck);

    const parapet = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.0, 1.1, 3.0)),
      deckMat
    );
    parapet.position.y = height + 0.65;
    parapet.castShadow = this.enableShadows;
    group.add(parapet);

    const cabGlass = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.6, 0.9, 2.6)),
      this.glassDarkMat
    );
    cabGlass.position.y = height + 1.55;
    group.add(cabGlass);

    const roof = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.4, 0.24, 3.4)),
      this.corrugatedMat
    );
    roof.position.y = height + 2.12;
    roof.castShadow = this.enableShadows;
    group.add(roof);

    this.registerObstacle(group, x, height / 2, z, 2.7, height + 2.2, 2.7, 'watchtower');
  }

  public addHangar(x: number, z: number, w: number, h: number, d: number, rotY = 0): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    const wallT = 0.55;

    // Left wall, Right wall, Rear wall (open front bay so player & bots can enter)
    const sideGeo = this.trackGeo(new THREE.BoxGeometry(wallT, h, d));
    const wallL = new THREE.Mesh(sideGeo, this.corrugatedMat);
    wallL.position.set(-w / 2 + wallT / 2, h / 2, 0);
    wallL.castShadow = this.enableShadows;
    wallL.receiveShadow = true;

    const wallR = new THREE.Mesh(sideGeo, this.corrugatedMat);
    wallR.position.set(w / 2 - wallT / 2, h / 2, 0);
    wallR.castShadow = this.enableShadows;
    wallR.receiveShadow = true;

    const wallBack = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w, h, wallT)),
      this.corrugatedMat
    );
    wallBack.position.set(0, h / 2, -d / 2 + wallT / 2);
    wallBack.castShadow = this.enableShadows;
    wallBack.receiveShadow = true;

    // Concrete floor slab inside hangar
    const slab = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w - 0.1, 0.08, d - 0.1)),
      this.darkConcreteMat
    );
    slab.position.set(0, 0.04, 0);
    slab.receiveShadow = true;

    // Sloped / arched steel roof
    const roof = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w + 0.6, 0.45, d + 0.6)),
      this.metalTrimMat
    );
    roof.position.set(0, h + 0.2, 0);
    roof.castShadow = this.enableShadows;

    const ridge = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w * 0.58, 0.75, d + 0.4)),
      this.corrugatedMat
    );
    ridge.position.set(0, h + 0.68, 0);
    ridge.castShadow = this.enableShadows;

    // Front steel header beam
    const header = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w, 0.85, 0.6)),
      this.hazardStripeMat
    );
    header.position.set(0, h - 0.42, d / 2 - 0.3);

    group.add(wallL, wallR, wallBack, slab, roof, ridge, header);
    this.addStaticMesh(group);

    // Transform local wall boxes to world AABB colliders (supports 0, PI/2, PI, -PI/2)
    const cos = Math.round(Math.cos(rotY));
    const sin = Math.round(Math.sin(rotY));
    const addLocalBox = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, tag: string) => {
      const wx = x + lx * cos + lz * sin;
      const wz = z - lx * sin + lz * cos;
      const wsx = Math.abs(sin) > 0 ? sz : sx;
      const wsz = Math.abs(sin) > 0 ? sx : sz;
      this.addColliderBox(wx, ly, wz, wsx, sy, wsz, tag);
    };

    addLocalBox(-w / 2 + wallT / 2, h / 2, 0, wallT + 0.2, h, d, 'hangar-wall');
    addLocalBox(w / 2 - wallT / 2, h / 2, 0, wallT + 0.2, h, d, 'hangar-wall');
    addLocalBox(0, h / 2, -d / 2 + wallT / 2, w, h, wallT + 0.2, 'hangar-back');
  }

  public addFenceSegment(x1: number, z1: number, x2: number, z2: number, h = 2.5): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const angle = Math.atan2(dx, dz);

    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    group.rotation.y = angle;

    const curb = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.32, 0.35, len)),
      this.darkConcreteMat
    );
    curb.position.y = 0.175;
    group.add(curb);

    const topRail = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.1, 0.1, len)),
      this.metalTrimMat
    );
    topRail.position.y = h;
    const midRail = topRail.clone();
    midRail.position.y = h * 0.52;
    group.add(topRail, midRail);

    const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.06, 0.06, h + 0.3, 6));
    const postCount = Math.max(2, Math.floor(len / 3.5) + 1);
    for (let i = 0; i < postCount; i++) {
      const pz = -len / 2 + (i / (postCount - 1)) * len;
      const post = new THREE.Mesh(postGeo, this.steelDarkMat);
      post.position.set(0, (h + 0.3) / 2, pz);
      group.add(post);
    }

    const panelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.5,
        metalness: 0.7,
        wireframe: true,
      })
    );
    const meshPanel = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.04, h - 0.35, len, 1, 4, Math.max(4, Math.round(len)))),
      panelMat
    );
    meshPanel.position.y = 0.35 + (h - 0.35) / 2;
    group.add(meshPanel);

    // Axis-aligned bounds
    const isAlongX = Math.abs(dx) >= Math.abs(dz);
    this.registerObstacle(
      group,
      cx,
      h / 2,
      cz,
      isAlongX ? len : 0.45,
      h + 0.3,
      isAlongX ? 0.45 : len,
      'fence'
    );
  }

  public addSecurityGate(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Guard booth
    const booth = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.6, 2.7, 2.6)),
      this.concreteMat
    );
    booth.position.set(-4.2, 1.35, 0);
    booth.castShadow = this.enableShadows;
    booth.receiveShadow = true;
    const boothRoof = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(3.0, 0.25, 3.0)),
      this.metalTrimMat
    );
    boothRoof.position.set(-4.2, 2.8, 0);
    const boothGlass = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.68, 0.85, 1.8)),
      this.glassDarkMat
    );
    boothGlass.position.set(-4.2, 1.9, 0);
    group.add(booth, boothRoof, boothGlass);

    // Striped open checkpoint arch & barrier post
    const postR = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.6, 1.3, 0.6)),
      this.hazardStripeMat
    );
    postR.position.set(3.8, 0.65, 0);
    const arm = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.14, 0.14, 4.4)),
      this.hazardStripeMat
    );
    arm.position.set(3.8, 2.6, 0);
    arm.rotation.x = 0.95;
    group.add(postR, arm);

    this.addStaticMesh(group);
    this.addColliderBox(x - 4.2, 1.4, z, 2.7, 2.8, 2.7, 'gate-booth');
    this.addColliderBox(x + 3.8, 0.7, z, 0.75, 1.4, 0.75, 'gate-post');
  }

  public addSandbagWall(x: number, z: number, length = 3.6, rotY = 0): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const bagGeo = this.trackGeo(new THREE.BoxGeometry(0.82, 0.34, 0.56));
    const cols = Math.max(2, Math.floor(length / 0.82));
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < cols; col++) {
        const bag = new THREE.Mesh(bagGeo, this.sandbagMat);
        const bx = -((cols - 1) * 0.82) / 2 + col * 0.82 + (row % 2 === 1 ? 0.15 : 0);
        bag.position.set(bx, 0.17 + row * 0.32, (row % 2 === 1 ? 0.04 : -0.04));
        bag.castShadow = this.enableShadows;
        bag.receiveShadow = true;
        group.add(bag);
      }
    }

    const isRotated = Math.abs(Math.sin(rotY)) > 0.7;
    this.registerObstacle(
      group,
      x,
      0.55,
      z,
      isRotated ? 0.85 : length,
      1.1,
      isRotated ? length : 0.85,
      'sandbag'
    );
  }

  public addIndustrialSilo(x: number, z: number, radius = 2.1, height = 7.2): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const tank = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(radius, radius, height, 16)),
      this.rustMat
    );
    tank.position.y = height / 2 + 0.6;
    tank.castShadow = this.enableShadows;
    tank.receiveShadow = true;
    group.add(tank);

    const cap = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(radius, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
      this.metalTrimMat
    );
    cap.position.y = height + 0.6;
    group.add(cap);

    const ringGeo = this.trackGeo(new THREE.CylinderGeometry(radius + 0.08, radius + 0.08, 0.22, 16));
    for (const ry of [1.8, 4.2, 6.4]) {
      const ring = new THREE.Mesh(ringGeo, this.hazardYellowMat);
      ring.position.y = ry;
      group.add(ring);
    }

    this.registerObstacle(group, x, height / 2, z, radius * 2, height + 1.5, radius * 2, 'silo');
  }

  public addPipelineRun(
    x: number,
    z: number,
    length: number,
    yHeight: number,
    alongX: boolean
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const pipeMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.35, metalness: 0.75 })
    );
    const pipe = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.42, 0.42, length, 12)),
      pipeMat
    );
    if (alongX) {
      pipe.rotation.z = Math.PI / 2;
    } else {
      pipe.rotation.x = Math.PI / 2;
    }
    pipe.position.y = yHeight;
    pipe.castShadow = this.enableShadows;
    pipe.receiveShadow = true;
    group.add(pipe);

    // Support H-stanchions
    const postGeo = this.trackGeo(new THREE.BoxGeometry(0.32, yHeight, 0.32));
    const offsets = [-length * 0.38, 0, length * 0.38];
    for (const off of offsets) {
      const stanchion = new THREE.Mesh(postGeo, this.hazardYellowMat);
      stanchion.position.set(alongX ? off : 0, yHeight / 2, alongX ? 0 : off);
      stanchion.castShadow = this.enableShadows;
      group.add(stanchion);
      this.addColliderBox(
        x + (alongX ? off : 0),
        yHeight / 2,
        z + (alongX ? 0 : off),
        0.55,
        yHeight + 0.5,
        0.55,
        'pipe-stanchion'
      );
    }

    this.addStaticMesh(group);
    // Low pipes block passage; overhead pipes (> 2.3m) allow walking underneath!
    if (yHeight < 2.2) {
      this.addColliderBox(
        x,
        yHeight,
        z,
        alongX ? length : 0.95,
        0.95,
        alongX ? 0.95 : length,
        'pipe-low'
      );
    }
  }

  public addElevatedPlatformWithStairs(
    x: number,
    z: number,
    w: number,
    d: number,
    elevation = 2.1,
    stairSide: 'north' | 'south' | 'east' | 'west'
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const deck = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w, 0.24, d)),
      this.rustMat
    );
    deck.position.y = elevation - 0.12;
    deck.castShadow = this.enableShadows;
    deck.receiveShadow = true;
    group.add(deck);

    // Corner support pillars
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.28, elevation, 0.28));
    for (const [lx, lz] of [
      [-w / 2 + 0.2, -d / 2 + 0.2],
      [w / 2 - 0.2, -d / 2 + 0.2],
      [-w / 2 + 0.2, d / 2 - 0.2],
      [w / 2 - 0.2, d / 2 - 0.2],
    ]) {
      const leg = new THREE.Mesh(legGeo, this.steelDarkMat);
      leg.position.set(lx, elevation / 2, lz);
      leg.castShadow = this.enableShadows;
      group.add(leg);
    }

    // Yellow safety railings on non-stair sides (visual + low edge)
    const addRail = (rx: number, rz: number, rw: number, rd: number) => {
      const rail = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(rw, 0.08, rd)),
        this.hazardYellowMat
      );
      rail.position.set(rx, elevation + 0.95, rz);
      group.add(rail);
    };
    if (stairSide !== 'north') addRail(0, -d / 2 + 0.06, w, 0.08);
    if (stairSide !== 'south') addRail(0, d / 2 - 0.06, w, 0.08);
    if (stairSide !== 'west') addRail(-w / 2 + 0.06, 0, 0.08, d);
    if (stairSide !== 'east') addRail(w / 2 - 0.06, 0, 0.08, d);

    this.addStaticMesh(group);

    // Main platform deck collider (thin deck at top + pillars, or solid platform block so bots stay around)
    this.addColliderBox(x, elevation / 2, z, w, elevation, d, 'platform');

    // Stepped Stairs (7 steps of 0.30m rise so player climbs smoothly!)
    const steps = 7;
    const stepRise = elevation / steps;
    const stepRun = 0.58;
    const stairWidth = 2.2;

    for (let s = 1; s <= steps; s++) {
      const h = s * stepRise;
      const distOut = (steps - s + 0.5) * stepRun;
      let sx = x;
      let sz = z;
      let sw = stairWidth;
      let sd = stepRun;

      if (stairSide === 'south') {
        sz = z + d / 2 + distOut;
      } else if (stairSide === 'north') {
        sz = z - d / 2 - distOut;
      } else if (stairSide === 'east') {
        sx = x + w / 2 + distOut;
        sw = stepRun;
        sd = stairWidth;
      } else {
        sx = x - w / 2 - distOut;
        sw = stepRun;
        sd = stairWidth;
      }

      const stepMesh = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(sw, h, sd)),
        this.metalTrimMat
      );
      stepMesh.position.set(sx, h / 2, sz);
      stepMesh.castShadow = this.enableShadows;
      stepMesh.receiveShadow = true;
      this.registerObstacle(stepMesh, sx, h / 2, sz, sw, h, sd, 'stair-step');
    }
  }

  public addDesertBunker(x: number, z: number, rotY = 0): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    const bunkerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.desertConcrete,
        normalMap: this.textures.desertConcreteNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.88,
        metalness: 0.04,
      })
    );

    const w = 6.2;
    const h = 3.1;
    const d = 5.4;
    const t = 0.55;

    const wallL = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(t, h, d)), bunkerMat);
    wallL.position.set(-w / 2 + t / 2, h / 2, 0);
    wallL.castShadow = this.enableShadows;
    wallL.receiveShadow = true;

    const wallR = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(t, h, d)), bunkerMat);
    wallR.position.set(w / 2 - t / 2, h / 2, 0);
    wallR.castShadow = this.enableShadows;
    wallR.receiveShadow = true;

    // Front low parapet with firing slit
    const frontLow = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w, 1.25, t)), bunkerMat);
    frontLow.position.set(0, 0.625, d / 2 - t / 2);
    frontLow.castShadow = this.enableShadows;

    const roof = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w + 0.5, 0.48, d + 0.5)),
      bunkerMat
    );
    roof.position.set(0, h + 0.24, 0);
    roof.castShadow = this.enableShadows;
    roof.receiveShadow = true;

    const camoNet = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(w + 0.8, 0.12, d + 0.8)),
      this.sandbagMat
    );
    camoNet.position.set(0, h + 0.54, 0);

    group.add(wallL, wallR, frontLow, roof, camoNet);
    this.addStaticMesh(group);

    const cos = Math.round(Math.cos(rotY));
    const sin = Math.round(Math.sin(rotY));
    const addLocal = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number) => {
      const wx = x + lx * cos + lz * sin;
      const wz = z - lx * sin + lz * cos;
      const wsx = Math.abs(sin) > 0 ? sz : sx;
      const wsz = Math.abs(sin) > 0 ? sx : sz;
      this.addColliderBox(wx, ly, wz, wsx, sy, wsz, 'bunker-wall');
    };
    addLocal(-w / 2 + t / 2, h / 2, 0, t + 0.15, h, d);
    addLocal(w / 2 - t / 2, h / 2, 0, t + 0.15, h, d);
    addLocal(0, 0.625, d / 2 - t / 2, w, 1.25, t + 0.15);
  }

  public addMountainRing(count = 18, minRadius = 64, maxRadius = 112): void {
    const rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#a36b43',
        roughness: 0.94,
        metalness: 0.02,
        flatShading: true,
      })
    );
    const rockDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7f5032',
        roughness: 0.95,
        metalness: 0.02,
        flatShading: true,
      })
    );

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const dist = minRadius + ((i * 19) % 35);
      const px = Math.cos(angle) * Math.min(dist, maxRadius);
      const pz = Math.sin(angle) * Math.min(dist, maxRadius);
      const radius = 14 + (i % 4) * 5;
      const height = 16 + (i % 5) * 6;

      const peak = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(radius, height, 6)),
        i % 2 === 0 ? rockMat : rockDarkMat
      );
      peak.position.set(px, height / 2 - 0.5, pz);
      peak.rotation.y = i * 0.7;
      this.group.add(peak);
    }
  }

  public addSkylineRing(colorHex = '#525b66'): void {
    const mat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.9, metalness: 0.1 })
    );
    const blocks: Array<[number, number, number, number, number]> = [
      [-68, -75, 24, 34, 22],
      [-25, -82, 20, 44, 18],
      [22, -78, 26, 38, 20],
      [68, -70, 22, 28, 22],
      [-76, 12, 20, 30, 28],
      [78, 8, 22, 36, 26],
      [-64, 72, 24, 32, 22],
      [15, 80, 28, 40, 20],
      [66, 74, 22, 28, 24],
    ];
    for (const [sx, sz, sw, sh, sd] of blocks) {
      const tower = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(sw, sh, sd)), mat);
      tower.position.set(sx, sh / 2 - 0.1, sz);
      this.group.add(tower);
    }
  }

  public addInstancedTrees(
    entries: Array<{ x: number; z: number; scale?: number; collider?: boolean }>
  ): void {
    if (entries.length === 0) return;

    const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 2.5, 8));
    const trunkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.treeBark,
        normalMap: this.textures.treeBarkNormal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    const foliageLowGeo = this.trackGeo(new THREE.DodecahedronGeometry(1.45, 1));
    const foliageTopGeo = this.trackGeo(new THREE.DodecahedronGeometry(1.12, 1));
    const foliageMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2e4a2b',
        roughness: 0.86,
        metalness: 0.02,
      })
    );
    const foliageTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#3b5d36',
        roughness: 0.84,
        metalness: 0.02,
      })
    );

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, entries.length);
    const crownsLow = new THREE.InstancedMesh(foliageLowGeo, foliageMat, entries.length);
    const crownsTop = new THREE.InstancedMesh(foliageTopGeo, foliageTopMat, entries.length);
    trunks.castShadow = this.enableShadows;
    trunks.receiveShadow = true;
    crownsLow.castShadow = this.enableShadows;
    crownsLow.receiveShadow = true;
    crownsTop.castShadow = this.enableShadows;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < entries.length; i++) {
      const { x, z, scale = 1, collider = false } = entries[i];
      const rot = (i * 1.37) % (Math.PI * 2);

      dummy.position.set(x, 1.25 * scale, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 2.85 * scale, z);
      dummy.rotation.set(0.08, rot + 0.5, 0.05);
      dummy.scale.set(scale * 1.05, scale * 0.82, scale * 1.05);
      dummy.updateMatrix();
      crownsLow.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + 0.14 * scale, 3.85 * scale, z - 0.1 * scale);
      dummy.rotation.set(-0.06, rot + 1.1, 0);
      dummy.scale.set(scale, scale * 0.9, scale);
      dummy.updateMatrix();
      crownsTop.setMatrixAt(i, dummy.matrix);

      if (collider) {
        this.addColliderBox(x, 1.6 * scale, z, 0.65 * scale, 3.2 * scale, 0.65 * scale, 'tree-trunk');
      }
    }

    trunks.instanceMatrix.needsUpdate = true;
    crownsLow.instanceMatrix.needsUpdate = true;
    crownsTop.instanceMatrix.needsUpdate = true;
    this.group.add(trunks, crownsLow, crownsTop);
  }

  public addInstancedDesertScrub(
    entries: Array<{ x: number; z: number; scale?: number }>
  ): void {
    if (entries.length === 0) return;

    const stemGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 2.1, 7));
    const armGeo = this.trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 0.85, 6));
    const brushGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.58, 0));

    const cactusMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#4f6b3a',
        normalMap: this.textures.treeBarkNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.82,
        metalness: 0.02,
      })
    );
    const dryBrushMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#766745',
        roughness: 0.94,
        metalness: 0,
      })
    );

    const stems = new THREE.InstancedMesh(stemGeo, cactusMat, entries.length);
    const arms = new THREE.InstancedMesh(armGeo, cactusMat, entries.length);
    const brushes = new THREE.InstancedMesh(brushGeo, dryBrushMat, entries.length);
    stems.castShadow = this.enableShadows;
    arms.castShadow = this.enableShadows;
    brushes.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < entries.length; i++) {
      const { x, z, scale = 1 } = entries[i];
      const rot = (i * 2.13) % (Math.PI * 2);

      dummy.position.set(x, 1.05 * scale, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      stems.setMatrixAt(i, dummy.matrix);

      dummy.position.set(
        x + Math.cos(rot) * 0.28 * scale,
        1.25 * scale,
        z - Math.sin(rot) * 0.28 * scale
      );
      dummy.rotation.set(0, rot, 0.55);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      arms.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x - Math.cos(rot) * 0.45 * scale, 0.34 * scale, z + 0.35 * scale);
      dummy.rotation.set(0.2, rot + 0.8, 0.1);
      dummy.scale.set(scale * 1.1, scale * 0.68, scale * 1.1);
      dummy.updateMatrix();
      brushes.setMatrixAt(i, dummy.matrix);
    }

    stems.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    brushes.instanceMatrix.needsUpdate = true;
    this.group.add(stems, arms, brushes);
  }

  public addRockBouldersLOD(
    entries: Array<{ x: number; z: number; radius?: number; collider?: boolean }>,
    desertTone = true
  ): void {
    if (entries.length === 0) return;

    const highGeo = this.trackGeo(new THREE.IcosahedronGeometry(1, 2));
    const posAttr = highGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const warp = 0.88 + 0.22 * Math.sin(vx * 3.7 + vy * 2.3 + vz * 4.1);
      posAttr.setXYZ(i, vx * warp, vy * warp * 0.78, vz * warp);
    }
    highGeo.computeVertexNormals();

    const lowGeo = this.trackGeo(new THREE.IcosahedronGeometry(1, 0));
    const mat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: desertTone ? '#9e724e' : '#65696e',
        normalMap: desertTone ? this.textures.sandNormal : this.textures.earthNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.94,
        metalness: 0.02,
        flatShading: true,
      })
    );

    for (let i = 0; i < entries.length; i++) {
      const { x, z, radius = 1.2, collider = false } = entries[i];
      const lod = new THREE.LOD();
      const hiMesh = new THREE.Mesh(highGeo, mat);
      hiMesh.castShadow = this.enableShadows;
      hiMesh.receiveShadow = true;
      const loMesh = new THREE.Mesh(lowGeo, mat);

      lod.addLevel(hiMesh, 0);
      lod.addLevel(loMesh, 22);
      lod.position.set(x, radius * 0.42, z);
      lod.rotation.set((i % 3) * 0.2, i * 1.15, 0);
      lod.scale.set(radius * 1.15, radius * 0.82, radius);
      this.group.add(lod);

      if (collider) {
        this.addStaticMesh(lod);
        this.addColliderBox(x, radius * 0.5, z, radius * 1.9, radius * 1.25, radius * 1.75, 'boulder');
      }
    }
  }

  public addHazardBarrelsLOD(
    entries: Array<{ x: number; z: number; color?: 'red' | 'amber' | 'slate' }>,
    withCollider = true
  ): void {
    if (entries.length === 0) return;

    const hiBodyGeo = this.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 14));
    const hiRingGeo = this.trackGeo(new THREE.TorusGeometry(0.365, 0.024, 6, 14));
    const loBodyGeo = this.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 7));

    const mats = {
      red: this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#991b1b',
          normalMap: this.textures.rustSteelNormal,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.56,
          metalness: 0.48,
        })
      ),
      amber: this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#b45309',
          normalMap: this.textures.rustSteelNormal,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.54,
          metalness: 0.46,
        })
      ),
      slate: this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#334155',
          normalMap: this.textures.rustSteelNormal,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.5,
          metalness: 0.55,
        })
      ),
    };

    for (let i = 0; i < entries.length; i++) {
      const { x, z, color = 'red' } = entries[i];
      const mat = mats[color];

      const hiGroup = new THREE.Group();
      const body = new THREE.Mesh(hiBodyGeo, mat);
      body.position.y = 0.525;
      body.castShadow = this.enableShadows;
      body.receiveShadow = true;
      const ring1 = new THREE.Mesh(hiRingGeo, this.steelDarkMat);
      ring1.rotation.x = Math.PI / 2;
      ring1.position.y = 0.34;
      const ring2 = ring1.clone();
      ring2.position.y = 0.72;
      hiGroup.add(body, ring1, ring2);

      const loMesh = new THREE.Mesh(loBodyGeo, mat);
      loMesh.position.y = 0.525;

      const lod = new THREE.LOD();
      lod.addLevel(hiGroup, 0);
      lod.addLevel(loMesh, 20);
      lod.position.set(x, 0, z);
      this.group.add(lod);

      if (withCollider) {
        this.addStaticMesh(lod);
        this.addColliderBox(x, 0.55, z, 0.78, 1.1, 0.78, 'barrel');
      }
    }
  }

  public addStreetLights(
    entries: Array<{ x: number; z: number; rotY?: number; warm?: boolean }>
  ): void {
    if (entries.length === 0) return;

    const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 8));
    const armGeo = this.trackGeo(new THREE.BoxGeometry(0.1, 0.1, 1.35));
    const lampGeo = this.trackGeo(new THREE.BoxGeometry(0.28, 0.08, 0.52));

    const warmLampMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fbbf24',
        emissiveIntensity: 1.55,
        roughness: 0.2,
      })
    );

    const poles = new THREE.InstancedMesh(poleGeo, this.metalTrimMat, entries.length);
    const arms = new THREE.InstancedMesh(armGeo, this.metalTrimMat, entries.length);
    const lamps = new THREE.InstancedMesh(lampGeo, warmLampMat, entries.length);
    poles.castShadow = this.enableShadows;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < entries.length; i++) {
      const { x, z, rotY = 0 } = entries[i];
      const sin = Math.sin(rotY);
      const cos = Math.cos(rotY);

      dummy.position.set(x, 2.7, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + sin * 0.62, 5.32, z + cos * 0.62);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();
      arms.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + sin * 1.12, 5.24, z + cos * 1.12);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();
      lamps.setMatrixAt(i, dummy.matrix);
    }

    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    this.group.add(poles, arms, lamps);
  }

  public finalize(playerPosition: THREE.Vector3, playerYaw: number) {
    return {
      id: this.id,
      name: this.name,
      group: this.group,
      colliders: this.colliders,
      worldMeshes: this.worldMeshes,
      spawnPoints: this.spawnPoints,
      patrolWaypoints: this.patrolWaypoints,
      coverPoints: this.coverPoints,
      bounds: this.bounds,
      fog: this.fog,
      playerSpawn: { position: playerPosition, yaw: playerYaw },
      dispose: () => {
        for (let i = 0; i < this.disposables.length; i++) {
          this.disposables[i].dispose();
        }
      },
    };
  }
}
