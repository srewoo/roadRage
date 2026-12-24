/* Optional photorealistic road traffic (hatchbacks, scooters, cruising bikes). */
window.ApexTraffic = (() => {
  'use strict';

  const specs = {
    'car-silver':    { asset: 'traffic-car.webp',          scale: 1.12, halfWidth: 0.92, halfLen: 2.0,  minKph: 64, maxKph: 82, lanes: [-0.50, 0.50], isCar: true },
    'car-red':       { asset: 'traffic-car-red.webp',      scale: 1.12, halfWidth: 0.92, halfLen: 2.0,  minKph: 68, maxKph: 88, lanes: [-0.50, 0.50], isCar: true },
    'car-black':     { asset: 'traffic-car-black.webp',    scale: 1.12, halfWidth: 0.92, halfLen: 2.0,  minKph: 62, maxKph: 80, lanes: [-0.50, 0.50], isCar: true },
    'scooter-olive': { asset: 'traffic-scooter.webp',      scale: 0.96, halfWidth: 0.42, halfLen: 0.95, minKph: 42, maxKph: 56, lanes: [-0.66, 0.66], isCar: false },
    'scooter-navy':  { asset: 'traffic-scooter-navy.webp', scale: 0.96, halfWidth: 0.42, halfLen: 0.95, minKph: 46, maxKph: 60, lanes: [-0.66, 0.66], isCar: false }
  };
  const types = ['car-red', 'scooter-olive', 'car-silver', 'scooter-navy', 'car-black', 'scooter-olive', 'car-red', 'scooter-navy'];
  const sprites = new Map();
  let requested = false;

  function requestArt() {
    if (requested || typeof Image === 'undefined') return;
    requested = true;
    for (const spec of Object.values(specs)) {
      const img = new Image();
      img.onload = () => {
        sprites.set(spec.asset, img);
        window.dispatchEvent(new Event('apex:asset'));
      };
      img.src = (window.ApexAssets?.[spec.asset]) || ('assets/' + spec.asset);
    }
  }

  function create(length) {
    const vehicles = [];
    const count = 8;
    let seed = 1337;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    function spawn(idx, minD) {
      const type = types[idx % types.length];
      const spec = specs[type];
      const lane = spec.lanes[Math.floor(rand() * spec.lanes.length)];
      const speed = spec.minKph + rand() * (spec.maxKph - spec.minKph);
      return {
        id: 'traffic-' + idx,
        type,
        asset: spec.asset,
        scale: spec.scale,
        halfWidth: spec.halfWidth,
        halfLen: spec.halfLen,
        isCar: spec.isCar,
        distance: minD,
        lateral: lane + (rand() - 0.5) * 0.08,
        speed,
        leanAngle: 0,
        lastHit: -10
      };
    }

    for (let i = 0; i < count; i++) {
      const dist = 75 + i * 72 + rand() * 30;
      if (dist < length - 30) vehicles.push(spawn(i, dist));
    }

    function advance(player, dt, world, collisions) {
      const halfRoad = world?.roadHalf || 4.65;
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        v.distance += (v.speed / 3.6) * dt;
        // Recycle vehicles far behind the player to keep a steady stream ahead
        if (v.distance < player.distance - 30 && player.distance + 420 < length) {
          const maxAhead = vehicles.reduce((m, o) => Math.max(m, o.distance), player.distance + 180);
          const fresh = spawn(i + Math.floor(player.time * 10), Math.max(player.distance + 210, maxAhead + 55 + (i % 3) * 18));
          vehicles[i] = fresh;
          continue;
        }
        if (player.crash || player.time - v.lastHit < 0.45) continue;
        const dz = Math.abs(player.distance - v.distance);
        if (dz > v.halfLen + 0.65) continue;
        const dx = (player.lateral - v.lateral) * halfRoad;
        const hitW = v.halfWidth + 0.42;
        if (Math.abs(dx) < hitW) {
          v.lastHit = player.time;
          const side = dx >= 0 ? -1 : 1;
          const relSpeed = Math.max(3, Math.abs(player.speed - v.speed) / 3.6);
          const hard = relSpeed > 11.5 || (v.isCar && relSpeed > 7.5);
          player.lateralVelocity = -side * Math.max(3.5, Math.min(8, relSpeed * 0.6));
          player.lateral += (-side * (hitW - Math.abs(dx) + 0.15)) / halfRoad;
          player.speed = Math.max(12, player.speed - Math.min(35, relSpeed * 2.2));
          player.impact = { id: Math.floor(player.time * 1000) + i, age: 0, type: v.isCar ? 'rail' : 'rider', side, normalSpeed: relSpeed, severity: Math.min(1, relSpeed / 14), scraping: 0 };
          if (hard && collisions?.knockout) {
            const pVz = Math.max(6, player.speed / 3.6 * 0.85);
            collisions.knockout(player, -side, player.lateralVelocity, pVz);
            player.eliminated = false;
          }
        }
      }

      // Check AI rivals against traffic: if a rival hits a traffic car or scooter, make them fall & recover!
      if (Array.isArray(player.rivals)) {
        for (const rival of player.rivals) {
          if (rival.crash || rival.eliminated || rival.finishTime != null) continue;
          for (let i = 0; i < vehicles.length; i++) {
            const v = vehicles[i];
            if (Math.abs(rival.distance - v.distance) > v.halfLen + 0.65) continue;
            const rdx = (rival.lateral - v.lateral) * halfRoad;
            const rHitW = v.halfWidth + 0.42;
            if (Math.abs(rdx) < rHitW) {
              const rSide = rdx >= 0 ? 1 : -1;
              const rRel = Math.max(3, Math.abs(rival.speed - v.speed) / 3.6);
              const rHard = v.isCar ? rRel > 4.0 : rRel > 8.5;
              rival.lateral += (rSide * (rHitW - Math.abs(rdx) + 0.18)) / halfRoad;
              rival.lateralVelocity = rSide * Math.max(3.2, Math.min(6.0, rRel * 0.5));
              rival.speed = Math.max(10, rival.speed - Math.min(40, rRel * 2.5));
              if (rHard && collisions?.knockout) {
                const vz = Math.max(6, rival.speed / 3.6 * 0.9);
                collisions.knockout(rival, rSide, rival.lateralVelocity, vz);
                // Traffic crashes knock rivals down temporarily (not permanently eliminated)
                rival.eliminated = false;
              }
              break;
            }
          }
        }
      }
    }

    return { vehicles, advance };
  }

  function draw(ctx, w, h, state) {
    if (!state.trafficEnabled || !Array.isArray(state.traffic) || !state.traffic.length) return;
    requestArt();
    const world = window.ApexWorld;
    if (!world?.projectRival) return;

    const visible = [];
    for (const v of state.traffic) {
      if (v.distance <= state.distance + 0.6 || v.distance > state.distance + 260) continue;
      const img = sprites.get(v.asset);
      if (!img) continue;
      const p = world.projectRival(w, h, state, v);
      if (!p || p.occluded || !(p.height > 2) || !Number.isFinite(p.x + p.y + p.depth + p.height)) continue;
      visible.push({ v, img, p });
    }
    visible.sort((a, b) => b.p.depth - a.p.depth);

    for (const { v, img, p } of visible) {
      const drawH = p.height * v.scale;
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const drawW = drawH * aspect;
      const haze = Math.max(0.18, Math.min(1, 1 - (p.depth - 90) / 210));

      ctx.save();
      ctx.globalAlpha = haze;

      // Grounded soft contact shadow directly under tires
      const shadowW = drawW * (v.isCar ? 0.56 : 0.44);
      const shadowH = Math.max(2, drawH * 0.09);
      const sg = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, shadowW);
      sg.addColorStop(0, 'rgba(8, 12, 16, 0.72)');
      sg.addColorStop(0.55, 'rgba(12, 16, 20, 0.36)');
      sg.addColorStop(1, 'rgba(12, 16, 20, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, shadowW, shadowH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Photorealistic cutout sprite anchored flat at the tire line (p.y)
      ctx.drawImage(img, p.x - drawW * 0.5, p.y - drawH, drawW, drawH);
      ctx.restore();
    }
  }

  return { create, draw, requestArt };
})();
