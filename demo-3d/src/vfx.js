import * as THREE from '../vendor/three.module.min.js';

/**
 * 3D 战斗与大招特效系统（晴天高亮青金能量光效，清晰通透不糊屏）
 */
export function createVfxSystem(scene) {
  const group = new THREE.Group();
  group.name = 'VfxSystem';
  scene.add(group);

  const activeEffects = [];

  // 复用的基础几何体
  const ringGeo = new THREE.RingGeometry(0.65, 1.0, 36);
  ringGeo.rotateX(-Math.PI / 2);

  const sparkGeo = new THREE.OctahedronGeometry(0.085, 0);
  sparkGeo.scale(0.65, 1.55, 0.65);
  const dustGeo = new THREE.SphereGeometry(0.22, 8, 6);
  const pillarGeo = new THREE.ConeGeometry(0.32, 2.5, 5);
  pillarGeo.translate(0, 1.25, 0);

  /**
   * 奔跑脚步扬尘（轻盈阳光草屑尘雾）
   */
  function spawnDustPuff(pos) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#f2e8cc',
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const m = new THREE.Mesh(dustGeo, mat);
    m.position.copy(pos);
    m.position.y += 0.14;
    m.scale.setScalar(0.55);
    group.add(m);

    activeEffects.push({
      mesh: m,
      age: 0,
      life: 0.42,
      update(dt, p) {
        m.position.y += dt * 0.65;
        m.scale.setScalar(0.55 + p * 1.15);
        mat.opacity = (1 - p) * 0.58;
      },
      dispose() {
        group.remove(m);
        mat.dispose();
      },
    });
  }

  /**
   * 普攻「重锤顺劈」：立体青金月牙光弧 + 命中火花飞溅
   */
  function spawnSlashArc(pos, yaw) {
    // 1. 3D 月牙能量挥砍弧
    const arcGeo = new THREE.RingGeometry(1.15, 2.35, 24, 1, -Math.PI * 0.58, Math.PI * 1.12);
    const arcMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uProgress: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float r = length(p) * 2.0;
          float rim = smoothstep(0.45, 0.96, r);
          vec3 col = mix(vec3(0.25, 0.95, 1.0), vec3(1.0, 0.88, 0.36), rim);
          float alpha = (1.0 - uProgress) * smoothstep(0.42, 0.88, r) * 0.95;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const arcMesh = new THREE.Mesh(arcGeo, arcMat);
    arcMesh.position.copy(pos);
    arcMesh.position.y += 1.2;
    arcMesh.rotation.order = 'YXZ';
    arcMesh.rotation.y = yaw;
    arcMesh.rotation.x = Math.PI * 0.48;
    arcMesh.rotation.z = -0.25;
    arcMesh.renderOrder = 6;
    group.add(arcMesh);

    activeEffects.push({
      mesh: arcMesh,
      age: 0,
      life: 0.36,
      update(dt, p) {
        arcMat.uniforms.uProgress.value = p;
        arcMesh.rotation.z = -0.25 + p * 0.95;
        arcMesh.scale.setScalar(0.88 + p * 0.48);
      },
      dispose() {
        group.remove(arcMesh);
        arcGeo.dispose();
        arcMat.dispose();
      },
    });

    // 2. 命中青金火花颗粒
    spawnSparks(pos, 11, '#5cf6ff', '#ffd54f', 1.0);
  }

  /**
   * 粒子火花飞溅工具
   */
  function spawnSparks(origin, count, colorA, colorB, power = 1.0) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorA : colorB,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(sparkGeo, mat);
      m.position.copy(origin);
      m.position.y += 0.4 + Math.random() * 0.6;
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = (3.4 + Math.random() * 4.2) * power;
      const vx = Math.cos(ang) * spd;
      const vy = (3.2 + Math.random() * 4.5) * power;
      const vz = Math.sin(ang) * spd;
      group.add(m);

      let curVy = vy;
      activeEffects.push({
        mesh: m,
        age: 0,
        life: 0.45 + Math.random() * 0.25,
        update(dt, p) {
          curVy -= 13.5 * dt;
          m.position.x += vx * dt;
          m.position.y = Math.max(0.08, m.position.y + curVy * dt);
          m.position.z += vz * dt;
          m.rotation.x += dt * 9;
          m.rotation.y += dt * 7;
          m.scale.setScalar((1 - p) * (0.9 + 0.5 * power));
          mat.opacity = 1 - p;
        },
        dispose() {
          group.remove(m);
          mat.dispose();
        },
      });
    }
  }

  /**
   * 大招前摇：脚下旋转聚能圣光符环
   */
  function spawnUltCharge(pos) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffd954',
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const m = new THREE.Mesh(ringGeo, mat);
    m.position.set(pos.x, pos.y + 0.08, pos.z);
    m.scale.setScalar(2.6);
    m.renderOrder = 5;
    group.add(m);

    activeEffects.push({
      mesh: m,
      age: 0,
      life: 0.52,
      update(dt, p) {
        m.scale.setScalar(2.6 - p * 1.45);
        m.rotation.y += dt * 6.0;
        mat.opacity = Math.sin(p * Math.PI) * 0.92;
      },
      dispose() {
        group.remove(m);
        mat.dispose();
      },
    });
  }

  /**
   * 大招「圣钛裂地重锤」爆发特效：双重冲击波光环 + 7 座破土青金晶柱 + 冲天光柱 + 满屏圣辉星火
   */
  function spawnUltImpact(pos) {
    const impactY = Math.max(0.06, pos.y);

    // 1. 外环电光青冲击波（晴天清晰显色，不过曝泛白）
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#00cfff',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(ringGeo, outerMat);
    outerRing.position.set(pos.x, impactY + 0.06, pos.z);
    outerRing.renderOrder = 6;
    group.add(outerRing);

    // 2. 内环鎏金圣环
    const innerMat = new THREE.MeshBasicMaterial({
      color: '#ffb822',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerRing = new THREE.Mesh(ringGeo, innerMat);
    innerRing.position.set(pos.x, impactY + 0.1, pos.z);
    innerRing.renderOrder = 6;
    group.add(innerRing);

    // 3. 通透渐变圣辉冲击光柱（底部高亮、上部柔和消隐，绝不遮挡英雄与怪物主体！）
    const beamGeo = new THREE.CylinderGeometry(0.18, 0.54, 4.6, 16, 1, true);
    beamGeo.translate(0, 2.3, 0);
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uOpacity: { value: 0.42 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float vertFade = pow(1.0 - vUv.y, 1.7) * smoothstep(0.0, 0.08, vUv.y);
          float streak = 0.65 + 0.35 * sin(vUv.x * 37.699);
          vec3 col = mix(vec3(0.12, 0.86, 1.0), vec3(1.0, 0.86, 0.34), vUv.y * 0.65);
          gl_FragColor = vec4(col, vertFade * streak * uOpacity);
        }
      `,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(pos.x, impactY, pos.z);
    beam.renderOrder = 6;
    group.add(beam);

    activeEffects.push({
      mesh: outerRing,
      age: 0,
      life: 0.88,
      update(dt, p) {
        const ease = 1 - Math.pow(1 - p, 3);
        outerRing.scale.setScalar(0.8 + ease * 5.2);
        outerMat.opacity = (1 - p) * 0.86;

        innerRing.scale.setScalar(0.6 + ease * 3.5);
        innerMat.opacity = (1 - p) * 0.88;

        beam.scale.set(1 + p * 0.45, 1 - p * 0.2, 1 + p * 0.45);
        beamMat.uniforms.uOpacity.value = (1 - p) * 0.42;
      },
      dispose() {
        group.remove(outerRing, innerRing, beam);
        outerMat.dispose();
        innerMat.dispose();
        beamGeo.dispose();
        beamMat.dispose();
      },
    });

    // 4. 7 道环形破土而出的青金能量裂地尖柱（面向镜头正前方向错位降低，绝不遮挡英雄面部）
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + 0.52;
      const dist = 1.75 + (i % 2) * 0.82;
      const pMat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? '#4af2ff' : '#ffd54f',
        emissive: i % 2 === 0 ? '#00ccff' : '#ffaa00',
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.92,
        roughness: 0.15,
      });
      const pillar = new THREE.Mesh(pillarGeo, pMat);
      const px = pos.x + Math.cos(ang) * dist;
      const pz = pos.z + Math.sin(ang) * dist;
      pillar.position.set(px, impactY - 0.35, pz);
      pillar.rotation.z = -Math.cos(ang) * 0.28;
      pillar.rotation.x = Math.sin(ang) * 0.28;
      pillar.scale.set(0.82, 0.05, 0.82);
      group.add(pillar);

      const frontReduction = Math.sin(ang) > 0.45 ? 0.58 : 1.0;
      const targetH = (0.85 + (i % 3) * 0.34) * frontReduction;
      activeEffects.push({
        mesh: pillar,
        age: 0,
        life: 0.95,
        update(dt, p) {
          const rise = p < 0.22 ? p / 0.22 : 1;
          const fade = p > 0.55 ? (p - 0.55) / 0.45 : 0;
          pillar.scale.y = Math.max(0.05, rise * targetH * (1 - fade * 0.65));
          pMat.opacity = (1 - fade) * 0.92;
        },
        dispose() {
          group.remove(pillar);
          pMat.dispose();
        },
      });
    }

    // 5. 爆发 22 颗高能圣辉星火
    spawnSparks(pos, 22, '#5bf6ff', '#ffe066', 1.45);
  }

  /**
   * 守城怪重拳震地紫晶波纹
   */
  function spawnMonsterSlam(pos) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#c95bff',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.position.set(pos.x, pos.y + 0.08, pos.z);
    ring.renderOrder = 5;
    group.add(ring);

    activeEffects.push({
      mesh: ring,
      age: 0,
      life: 0.55,
      update(dt, p) {
        const ease = 1 - Math.pow(1 - p, 2);
        ring.scale.setScalar(0.8 + ease * 3.4);
        mat.opacity = (1 - p) * 0.85;
      },
      dispose() {
        group.remove(ring);
        mat.dispose();
      },
    });
    spawnSparks(pos, 10, '#cf6bff', '#ffba42', 0.9);
  }

  function update(dt) {
    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const fx = activeEffects[i];
      fx.age += dt;
      const p = Math.min(1, fx.age / fx.life);
      fx.update(dt, p);
      if (fx.age >= fx.life) {
        fx.dispose();
        activeEffects.splice(i, 1);
      }
    }
  }

  return {
    spawnDustPuff,
    spawnSlashArc,
    spawnUltCharge,
    spawnUltImpact,
    spawnMonsterSlam,
    update,
    getActiveCount: () => activeEffects.length,
  };
}
