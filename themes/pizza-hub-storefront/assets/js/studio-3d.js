import * as THREE from 'three';

(function initStudio3D() {
  'use strict';

  const reducedMotion = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const baseDir = String(window.PH_STUDIO_3D_BASE || '').replace(/\/+$/, '');
  const customHero = String(window.PH_CUSTOM_HERO_IMG || '').trim();
  const ver = String(window.PH_STUDIO_3D_VER || '620');

  function heroAssetUrl(file) {
    if (customHero) return customHero;
    return baseDir + '/' + file + '?v=' + encodeURIComponent(ver);
  }

  function explodedAssetUrl(file) {
    return baseDir + '/' + file + '?v=' + encodeURIComponent(ver);
  }

  const SCENE_CONFIG = {
    'coral-smash': {
      url: heroAssetUrl('hero-coral-smash.png'),
      explodedUrl: explodedAssetUrl('exploded-coral-smash.png'),
      tint: new THREE.Color(0xEDD8BC),
      glowColor: new THREE.Color(0xFFB085),
      accentA: 0xFF4D1C,
      accentB: 0xFFB703,
      scale: [3.84, 3.08],
      explodedScale: [3.55, 2.86],
      yOffset: 0.03
    },
    'parisian-pizza': {
      url: heroAssetUrl('hero-parisian-pizza.png'),
      explodedUrl: explodedAssetUrl('exploded-parisian-pizza.png'),
      tint: new THREE.Color(0xECE5D9),
      glowColor: new THREE.Color(0xF5C7B8),
      accentA: 0x1E7E48,
      accentB: 0xE12D2D,
      scale: [3.44, 3.44],
      explodedScale: [3.35, 2.80],
      yOffset: 0.05
    },
    'fresh-emerald': {
      url: heroAssetUrl('hero-fresh-emerald.png'),
      explodedUrl: explodedAssetUrl('exploded-fresh-emerald.png'),
      tint: new THREE.Color(0xCBF7D9),
      glowColor: new THREE.Color(0xA7F3D0),
      accentA: 0x16A34A,
      accentB: 0x65B741,
      scale: [3.80, 3.04],
      explodedScale: [3.50, 2.84],
      yOffset: 0.02
    },
    'amber-grill': {
      url: heroAssetUrl('hero-amber-grill.png'),
      explodedUrl: explodedAssetUrl('exploded-amber-grill.png'),
      tint: new THREE.Color(0xEED5AE),
      glowColor: new THREE.Color(0xFDE68A),
      accentA: 0xF59E0B,
      accentB: 0xD97706,
      scale: [3.84, 3.08],
      explodedScale: [3.55, 2.86],
      yOffset: 0.03
    }
  };

  const texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin('anonymous');
  const texCache = {};

  function loadTextureCached(url, onSuccess, onError) {
    if (texCache[url]) {
      onSuccess(texCache[url]);
      return;
    }
    texLoader.load(
      url,
      function (tex) {
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        texCache[url] = tex;
        onSuccess(tex);
      },
      undefined,
      onError
    );
  }

  function makeGlowTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
    g.addColorStop(0.52, 'rgba(255, 255, 255, 0.20)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  function makeShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
    g.addColorStop(0, 'rgba(34, 20, 8, 0.28)');
    g.addColorStop(0.55, 'rgba(34, 20, 8, 0.10)');
    g.addColorStop(1, 'rgba(34, 20, 8, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  function makeSoftOrbTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    g.addColorStop(0.48, 'rgba(255, 255, 255, 0.34)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  const sharedGlowTex = makeGlowTexture();
  const sharedShadowTex = makeShadowTexture();
  const sharedOrbTex = makeSoftOrbTexture();

  function spawnBokehOrbs(parentGroup, layout) {
    const list = [];
    layout.forEach(function (item, idx) {
      const mat = new THREE.SpriteMaterial({
        map: sharedOrbTex,
        color: idx % 2 === 0 ? 0xFF4D1C : 0xFFB703,
        transparent: true,
        opacity: item[4],
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(item[0], item[1], item[2]);
      sp.scale.set(item[3], item[3], 1);
      parentGroup.add(sp);
      list.push({
        sprite: sp,
        mat: mat,
        baseX: item[0],
        baseY: item[1],
        baseZ: item[2],
        depthParallax: item[2] >= 0 ? 0.24 : -0.14,
        phase: idx * 1.15
      });
    });
    return list;
  }

  /* =========================================================================
     ENGINE 1 : HERO 3D/4D WEBGL RELIEF STAGE (#bento-3d-canvas)
     ========================================================================= */
  const heroStage = document.getElementById('bento-3d-stage');
  const heroCanvas = document.getElementById('bento-3d-canvas');
  let heroSwitchFn = null;

  if (heroStage && heroCanvas) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: heroCanvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    } catch (err) {
      heroStage.classList.add('is-fallback');
      renderer = null;
    }

    if (renderer) {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 50);
      camera.position.set(0, 0.04, 5.55);
      camera.lookAt(0, 0.02, 0);

      const glowMat = new THREE.MeshBasicMaterial({
        map: sharedGlowTex,
        color: new THREE.Color(0xFFB085),
        transparent: true,
        opacity: 0.78,
        depthWrite: false
      });
      const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 3.9), glowMat);
      glowPlane.position.set(0, 0.02, -0.35);
      scene.add(glowPlane);

      const contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(3.85, 1.5),
        new THREE.MeshBasicMaterial({ map: sharedShadowTex, transparent: true, depthWrite: false })
      );
      contactShadow.rotation.x = -Math.PI * 0.44;
      contactShadow.position.set(0, -1.18, -0.25);
      scene.add(contactShadow);

      const rootGroup = new THREE.Group();
      scene.add(rootGroup);

      const heroMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uMap: { value: null },
          uHasTex: { value: 0.0 },
          uBackdropTint: { value: new THREE.Color(0xEDD8BC) },
          uPointer: { value: new THREE.Vector2(0, 0) },
          uOpacity: { value: 0.0 },
          uTime: { value: 0.0 }
        },
        vertexShader: `
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vNormalDir;
          varying float vDome;

          void main() {
            vUv = uv;
            vec2 centered = (uv - 0.5) * 2.0;
            float r2 = dot(centered * vec2(0.92, 1.04), centered * vec2(0.92, 1.04));
            float dome = pow(max(0.0, 1.0 - r2), 1.32);
            vDome = dome;

            vec3 pos = position;
            float breath = sin(uTime * 1.35 + centered.x * 2.4) * 0.011 * dome
                         + cos(uTime * 0.95 + centered.y * 2.1) * 0.007 * dome;
            pos.z += dome * 0.24 + breath;

            vec3 n = normalize(vec3(-centered.x * 0.46 * dome, -centered.y * 0.46 * dome, 1.0));
            vNormalDir = normalize(normalMatrix * n);

            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform float uHasTex;
          uniform vec3 uBackdropTint;
          uniform vec2 uPointer;
          uniform float uOpacity;

          varying vec2 vUv;
          varying vec3 vNormalDir;
          varying float vDome;

          void main() {
            if (uHasTex < 0.5) discard;
            vec4 tex = texture2D(uMap, vUv);
            if (tex.a < 0.015) discard;

            float maxC = max(max(tex.r, tex.g), tex.b);
            float minC = min(min(tex.r, tex.g), tex.b);
            float sat = maxC - minC;
            float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));

            float floorZone = smoothstep(0.30, 0.14, vUv.y) + smoothstep(0.66, 0.78, vUv.x) * smoothstep(0.46, 0.24, vUv.y);
            floorZone = clamp(floorZone, 0.0, 1.0);
            float neutralFloor = smoothstep(0.055, 0.012, sat) * smoothstep(0.74, 0.90, lum) * floorZone;
            vec3 baseRgb = mix(tex.rgb, tex.rgb * uBackdropTint, neutralFloor * 0.92);

            vec3 N = normalize(vNormalDir);
            vec3 V = vec3(0.0, 0.0, 1.0);
            vec3 lightDir = normalize(vec3(uPointer.x * 0.9 + 0.28, -uPointer.y * 0.8 + 0.45, 1.0));
            vec3 halfVec = normalize(lightDir + V);
            float spec = pow(max(dot(N, halfVec), 0.0), 16.0);
            float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

            vec3 litRgb = baseRgb
              + vec3(1.0, 0.97, 0.90) * (spec * 0.135 * vDome * (1.0 - neutralFloor))
              + vec3(1.0, 0.94, 0.85) * (fresnel * 0.14 * vDome * (1.0 - neutralFloor));

            float floorFade = mix(1.0, clamp((0.985 - lum) * 5.2, 0.0, 0.85), neutralFloor);
            gl_FragColor = vec4(litRgb, tex.a * floorFade * uOpacity);
          }
        `
      });

      const heroMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 96, 96), heroMat);
      rootGroup.add(heroMesh);

      const particleGroup = new THREE.Group();
      rootGroup.add(particleGroup);

      // 8 particules multi-plans (4 arrière-plan, 4 avant-plan) pour profondeur spatiale 3D
      const heroOrbs = spawnBokehOrbs(particleGroup, [
        [-1.62,  0.76, -0.35, 0.34, 0.24],
        [ 1.68, -0.58, -0.28, 0.40, 0.22],
        [-1.34, -0.82, -0.18, 0.26, 0.28],
        [ 1.38,  0.84, -0.15, 0.30, 0.24],
        [-1.12,  0.54,  0.42, 0.19, 0.30],
        [ 1.24, -0.34,  0.52, 0.22, 0.34],
        [-0.78, -0.74,  0.60, 0.16, 0.26],
        [ 0.92,  0.66,  0.68, 0.15, 0.28]
      ]);

      let isVisible = true;
      let pointerX = 0;
      let pointerY = 0;
      let curRotX = 0.03;
      let curRotY = -0.05;
      let curScrollP = 0;
      let targetScrollP = 0;
      let popScale = 1;
      let targetPopScale = 1;
      const clock = new THREE.Clock();

      heroSwitchFn = function (paletteKey) {
        const key = SCENE_CONFIG[paletteKey] ? paletteKey : 'coral-smash';
        const cfg = SCENE_CONFIG[key];
        heroOrbs.forEach(function (p, idx) {
          p.mat.color.setHex(idx % 2 === 0 ? cfg.accentA : cfg.accentB);
        });
        popScale = 0.94;
        targetPopScale = 1.0;

        loadTextureCached(
          cfg.url,
          function (tex) {
            heroStage.classList.remove('is-fallback');
            heroMesh.scale.set(cfg.scale[0], cfg.scale[1], 1);
            heroMesh.position.y = cfg.yOffset;
            heroMat.uniforms.uMap.value = tex;
            heroMat.uniforms.uBackdropTint.value.copy(cfg.tint);
            heroMat.uniforms.uHasTex.value = 1.0;
            heroMat.uniforms.uOpacity.value = 1.0;
            glowMat.color.copy(cfg.glowColor);
          },
          function () {
            heroStage.classList.add('is-fallback');
          }
        );
      };

      function resizeHero() {
        const rect = heroStage.getBoundingClientRect();
        const w = Math.max(240, rect.width);
        const h = Math.max(220, rect.height);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      resizeHero();
      window.addEventListener('resize', resizeHero);

      function updateHeroScroll() {
        const sy = window.scrollY || window.pageYOffset || 0;
        targetScrollP = Math.max(0, Math.min(1, sy / 540));
      }
      updateHeroScroll();
      window.addEventListener('scroll', updateHeroScroll, { passive: true });

      window.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        const rect = heroStage.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
          pointerY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
        }
      });

      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            isVisible = entry.isIntersecting;
          });
        }, { threshold: 0.04 });
        io.observe(heroStage);
      }

      function animateHero() {
        requestAnimationFrame(animateHero);
        if (!isVisible) return;

        const t = clock.getElapsedTime();
        curScrollP += (targetScrollP - curScrollP) * 0.085;

        const idleYaw = reducedMotion ? 0 : Math.sin(t * 0.72) * 0.075;
        const idlePitch = reducedMotion ? 0 : Math.cos(t * 0.54) * 0.036;

        const scrollYaw = reducedMotion ? 0 : curScrollP * 0.30;
        const scrollPitch = reducedMotion ? 0 : -curScrollP * 0.15;

        const targetY = Math.max(-0.42, Math.min(0.42, pointerX * 0.24 + idleYaw + scrollYaw));
        const targetX = Math.max(-0.28, Math.min(0.28, pointerY * 0.14 + idlePitch + scrollPitch));

        curRotY += (targetY - curRotY) * 0.085;
        curRotX += (targetX - curRotX) * 0.085;
        popScale += (targetPopScale - popScale) * 0.12;

        rootGroup.rotation.y = curRotY;
        rootGroup.rotation.x = curRotX;
        rootGroup.scale.setScalar(popScale);

        const floatY = reducedMotion ? 0 : Math.sin(t * 1.45) * 0.048;
        rootGroup.position.y = floatY;
        rootGroup.position.x = -curRotY * 0.18;
        rootGroup.position.z = reducedMotion ? 0 : curScrollP * 0.42;

        glowPlane.position.x = curRotY * 0.34 - pointerX * 0.14;
        glowPlane.position.y = 0.02 - curRotX * 0.22 + floatY * 0.4;

        heroMat.uniforms.uTime.value = reducedMotion ? 0.0 : t;
        heroMat.uniforms.uPointer.value.set(pointerX, pointerY);

        contactShadow.position.x = -curRotY * 0.28;
        const sScale = 1 - floatY * 0.45;
        contactShadow.scale.set(sScale, sScale, 1);

        if (!reducedMotion) {
          heroOrbs.forEach(function (p) {
            p.sprite.position.y = p.baseY + Math.sin(t * 1.55 + p.phase) * 0.075;
            p.sprite.position.x = p.baseX + Math.cos(t * 1.18 + p.phase) * 0.055 + pointerX * p.depthParallax;
            p.sprite.position.z = p.baseZ + curScrollP * 0.15;
          });
        }

        renderer.render(scene, camera);
      }
      animateHero();
    }
  }

  /* =========================================================================
     ENGINE 2 : DEDICATED 4D EXPLODED WEBGL SHOWCASE (#cinema-4d-canvas)
     ========================================================================= */
  const stage4d = document.getElementById('cinema-4d-stage');
  const canvas4d = document.getElementById('cinema-4d-canvas');
  const band4d = document.getElementById('cinema-4d-band');
  let explodedSwitchFn = null;

  if (stage4d && canvas4d) {
    let renderer4d;
    try {
      renderer4d = new THREE.WebGLRenderer({
        canvas: canvas4d,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      });
      renderer4d.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    } catch (err) {
      stage4d.classList.add('is-fallback');
      renderer4d = null;
    }

    if (renderer4d) {
      const scene4d = new THREE.Scene();
      const camera4d = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
      camera4d.position.set(0, 0.02, 5.6);
      camera4d.lookAt(0, 0, 0);

      const glowMat4d = new THREE.MeshBasicMaterial({
        map: sharedGlowTex,
        color: new THREE.Color(0xFFB085),
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
      const glowPlane4d = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.8), glowMat4d);
      glowPlane4d.position.set(0, 0.04, -0.40);
      scene4d.add(glowPlane4d);

      const shadow4d = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 1.35),
        new THREE.MeshBasicMaterial({ map: sharedShadowTex, transparent: true, depthWrite: false })
      );
      shadow4d.rotation.x = -Math.PI * 0.44;
      shadow4d.position.set(0, -1.24, -0.22);
      scene4d.add(shadow4d);

      const root4d = new THREE.Group();
      scene4d.add(root4d);

      const explodedMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uMap: { value: null },
          uHasTex: { value: 0.0 },
          uTime: { value: 0.0 },
          uScrollP: { value: 0.0 },
          uPointer: { value: new THREE.Vector2(0, 0) },
          uOpacity: { value: 0.0 }
        },
        vertexShader: `
          uniform float uTime;
          uniform float uScrollP;
          varying vec2 vUv;
          varying vec3 vNormalDir;
          varying float vDome;

          void main() {
            vUv = uv;
            vec2 centered = (uv - 0.5) * 2.0;
            float r2 = dot(centered * vec2(0.90, 0.96), centered * vec2(0.90, 0.96));
            float dome = pow(max(0.0, 1.0 - r2), 1.3);
            vDome = dome;

            vec3 pos = position;
            float breath = sin(uTime * 1.45 + uv.y * 5.0) * 0.011 * dome
                         + cos(uTime * 0.95 + centered.x * 2.2) * 0.007 * dome;

            // Séparation verticale 4D dynamique au défilement
            pos.y += (uv.y - 0.5) * uScrollP * 0.14;
            pos.z += dome * 0.22 + sin((uv.y - 0.5) * 3.14159) * uScrollP * 0.12 + breath;

            vec3 n = normalize(vec3(-centered.x * 0.44 * dome, -centered.y * 0.44 * dome, 1.0));
            vNormalDir = normalize(normalMatrix * n);

            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform float uHasTex;
          uniform vec2 uPointer;
          uniform float uOpacity;

          varying vec2 vUv;
          varying vec3 vNormalDir;
          varying float vDome;

          void main() {
            if (uHasTex < 0.5) discard;
            vec4 tex = texture2D(uMap, vUv);
            if (tex.a < 0.015) discard;

            vec3 N = normalize(vNormalDir);
            vec3 V = vec3(0.0, 0.0, 1.0);
            vec3 lightDir = normalize(vec3(uPointer.x * 0.85 + 0.25, -uPointer.y * 0.75 + 0.48, 1.0));
            vec3 halfVec = normalize(lightDir + V);
            float spec = pow(max(dot(N, halfVec), 0.0), 18.0);
            float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.7);

            vec3 litRgb = tex.rgb
              + vec3(1.0, 0.97, 0.90) * (spec * 0.12 * vDome)
              + vec3(1.0, 0.95, 0.88) * (fresnel * 0.13 * vDome);

            gl_FragColor = vec4(litRgb, tex.a * uOpacity);
          }
        `
      });

      const explodedMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 96, 96), explodedMat);
      root4d.add(explodedMesh);

      const orbs4dGroup = new THREE.Group();
      root4d.add(orbs4dGroup);

      // 6 particules multi-plans autour de l'assemblage éclaté 4D
      const orbs4d = spawnBokehOrbs(orbs4dGroup, [
        [-1.48,  0.72, -0.32, 0.32, 0.22],
        [ 1.50, -0.54, -0.24, 0.36, 0.20],
        [-1.18, -0.78, -0.14, 0.25, 0.24],
        [ 1.15,  0.78,  0.32, 0.18, 0.28],
        [-0.92,  0.48,  0.42, 0.16, 0.26],
        [ 1.04, -0.32,  0.48, 0.20, 0.30]
      ]);

      let is4dVisible = true;
      let ptr4dX = 0;
      let ptr4dY = 0;
      let cur4dRotY = 0;
      let cur4dRotX = 0;
      let cur4dScroll = 0;
      let pop4d = 1;
      let targetPop4d = 1;
      const clock4d = new THREE.Clock();

      explodedSwitchFn = function (paletteKey) {
        const key = SCENE_CONFIG[paletteKey] ? paletteKey : 'coral-smash';
        const cfg = SCENE_CONFIG[key];
        const fallbackEl = document.getElementById('cinema-4d-img');
        const targetUrl = cfg.explodedUrl || (fallbackEl ? fallbackEl.getAttribute('src') : '');

        orbs4d.forEach(function (p, idx) {
          p.mat.color.setHex(idx % 2 === 0 ? cfg.accentA : cfg.accentB);
        });
        glowMat4d.color.copy(cfg.glowColor);
        pop4d = 0.94;
        targetPop4d = 1.0;

        if (!targetUrl) return;
        loadTextureCached(
          targetUrl,
          function (tex) {
            stage4d.classList.remove('is-fallback');
            explodedMesh.scale.set(cfg.explodedScale[0], cfg.explodedScale[1], 1);
            explodedMat.uniforms.uMap.value = tex;
            explodedMat.uniforms.uHasTex.value = 1.0;
            explodedMat.uniforms.uOpacity.value = 1.0;
          },
          function () {
            stage4d.classList.add('is-fallback');
          }
        );
      };

      function resize4d() {
        const rect = stage4d.getBoundingClientRect();
        const w = Math.max(240, rect.width);
        const h = Math.max(240, rect.height);
        renderer4d.setSize(w, h, false);
        camera4d.aspect = w / h;
        camera4d.updateProjectionMatrix();
      }
      resize4d();
      window.addEventListener('resize', resize4d);

      if (!reducedMotion) {
        stage4d.addEventListener('pointermove', function (e) {
          if (e.pointerType && e.pointerType !== 'mouse') return;
          const r = stage4d.getBoundingClientRect();
          if (!r.width || !r.height) return;
          ptr4dX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
          ptr4dY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
          stage4d.style.setProperty('--lx', ((ptr4dX + 1) * 50).toFixed(1) + '%');
          stage4d.style.setProperty('--ly', ((ptr4dY + 1) * 50).toFixed(1) + '%');
        });
        stage4d.addEventListener('pointerleave', function () {
          ptr4dX = 0;
          ptr4dY = 0;
          stage4d.style.setProperty('--lx', '50%');
          stage4d.style.setProperty('--ly', '45%');
        });
      }

      if ('IntersectionObserver' in window) {
        const io4d = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            is4dVisible = entry.isIntersecting;
          });
        }, { rootMargin: '120px 0px', threshold: 0.01 });
        io4d.observe(stage4d);
      }

      function compute4dBandProgress() {
        if (!band4d) return 0;
        const rect = band4d.getBoundingClientRect();
        const vh = window.innerHeight || 900;
        const centerDist = (rect.top + rect.height * 0.5) - vh * 0.5;
        return Math.max(-1, Math.min(1, -centerDist / (vh * 0.72 + rect.height * 0.35)));
      }

      function animate4d() {
        requestAnimationFrame(animate4d);
        if (!is4dVisible) return;

        const t = clock4d.getElapsedTime();
        const targetP4d = compute4dBandProgress();
        cur4dScroll += (targetP4d - cur4dScroll) * 0.09;

        const idleYaw = reducedMotion ? 0 : Math.sin(t * 0.85) * 0.09;
        const idlePitch = reducedMotion ? 0 : Math.cos(t * 0.65) * 0.045;
        const scrollYaw = reducedMotion ? 0 : cur4dScroll * 0.34;
        const scrollPitch = reducedMotion ? 0 : -cur4dScroll * 0.16;

        const targetY = Math.max(-0.44, Math.min(0.44, (ptr4dX * 0.22) + idleYaw + scrollYaw));
        const targetX = Math.max(-0.26, Math.min(0.26, (ptr4dY * 0.14) + idlePitch + scrollPitch));

        cur4dRotY += (targetY - cur4dRotY) * 0.09;
        cur4dRotX += (targetX - cur4dRotX) * 0.09;
        pop4d += (targetPop4d - pop4d) * 0.12;

        root4d.rotation.y = cur4dRotY;
        root4d.rotation.x = cur4dRotX;
        root4d.scale.setScalar(pop4d);

        const floatY = reducedMotion ? 0 : Math.sin(t * 1.35) * 0.055;
        const zoomPush = reducedMotion ? 0 : Math.max(0, 1 - Math.abs(cur4dScroll)) * 0.28;
        root4d.position.y = floatY;
        root4d.position.x = -cur4dRotY * 0.16;
        root4d.position.z = zoomPush;

        glowPlane4d.position.x = cur4dRotY * 0.30 - ptr4dX * 0.12;
        glowPlane4d.position.y = 0.04 - cur4dRotX * 0.22 + floatY * 0.4;

        explodedMat.uniforms.uTime.value = reducedMotion ? 0.0 : t;
        explodedMat.uniforms.uScrollP.value = reducedMotion ? 0.0 : cur4dScroll;
        explodedMat.uniforms.uPointer.value.set(ptr4dX, ptr4dY);

        shadow4d.position.x = -cur4dRotY * 0.26;
        const sScale = 1 - floatY * 0.42;
        shadow4d.scale.set(sScale, sScale, 1);

        if (!reducedMotion) {
          orbs4d.forEach(function (p) {
            p.sprite.position.y = p.baseY + Math.sin(t * 1.45 + p.phase) * 0.08;
            p.sprite.position.x = p.baseX + Math.cos(t * 1.15 + p.phase) * 0.06 + ptr4dX * p.depthParallax;
            p.sprite.position.z = p.baseZ + cur4dScroll * 0.14;
          });
        }

        renderer4d.render(scene4d, camera4d);
      }
      animate4d();
    }
  }

  function switchScene(paletteKey) {
    if (heroSwitchFn) heroSwitchFn(paletteKey);
    if (explodedSwitchFn) explodedSwitchFn(paletteKey);

    Object.keys(SCENE_CONFIG).forEach(function (otherKey) {
      if (otherKey !== paletteKey) {
        const cfg = SCENE_CONFIG[otherKey];
        if (cfg.url && !texCache[cfg.url]) loadTextureCached(cfg.url, function () {}, function () {});
        if (cfg.explodedUrl && !texCache[cfg.explodedUrl]) loadTextureCached(cfg.explodedUrl, function () {}, function () {});
      }
    });
  }

  window.PHStudio3D = { switchScene: switchScene };
  const initialPalette = document.documentElement.getAttribute('data-palette')
    || document.documentElement.getAttribute('data-ph-theme')
    || 'coral-smash';
  switchScene(initialPalette);
})();
