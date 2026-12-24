/* Engine, intake, wind, road and impact sound for the browser. The simulation
   never depends on it: native hosts and test fixtures run without this file. */
window.ApexEngineAudio = (() => {
  'use strict';
  const limit = (v, low, high) => Math.max(low, Math.min(high, v));

  // `live` exposes the values the mix follows: sound, state, profile,
  // blip and model. Reading them through one object keeps the engine the owner.
  function create({live, motorcycles, baseProfile, gearing, redline, report}) {
    let audioContext, motor, lastImpactSound = 0;

    // Fourier series for a repeating 720° four-stroke cycle. Uneven crossplane
    // firing intervals (270/180/90/180°) give the exhaust a pulsing low register.
    function firingWave(intake, rideProfile = baseProfile) {
      const count = 64;
      const real = new Float32Array(count), imag = new Float32Array(count);
      const firing = rideProfile.firing.map(angle => angle / 720);
      for (let n = 1; n < count; n++) {
        const slope = intake ? 0.82 : 0.58;
        const decay = Math.exp(-n / (intake ? 16 : 34)) / Math.pow(n, slope);
        firing.forEach((phase, i) => {
          const weight = (intake ? [0.8, 1, 0.86, 0.93] : [1, 0.91, 0.95, 0.86])[i];
          real[n] += weight * decay * Math.cos(n * phase * Math.PI * 2);
          imag[n] -= weight * decay * Math.sin(n * phase * Math.PI * 2);
        });
      }
      return audioContext.createPeriodicWave(real, imag);
    }

    function buildMotor() {
      const ac = audioContext;
      const gain = () => { const g = ac.createGain(); g.gain.value = 0; return g; };
      const filter = (type, frequency, q) => {
        const f = ac.createBiquadFilter();
        f.type = type; f.frequency.value = frequency; f.Q.value = q;
        return f;
      };
      const master = gain();
      master.connect(ac.destination);
      const waves = Object.fromEntries(motorcycles.models.map(model => [model.id, [firingWave(false,model.physics),firingWave(true,model.physics)]]));
      function voice(intake) {
        const osc = ac.createOscillator();
        osc.setPeriodicWave(waves[live.model][Number(intake)]);
        const tone = filter(intake ? 'bandpass' : 'lowpass', intake ? 870 : 1500, intake ? 0.85 : 0.55);
        const level = gain();
        osc.connect(tone); tone.connect(level); level.connect(master); osc.start();
        return { osc, tone, level };
      }
      const exhaust = voice(false), intake = voice(true);
      const length = ac.sampleRate * 2;
      const noiseBuffer = ac.createBuffer(1, length, ac.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const wind = filter('lowpass', 550, 0.45), windLevel = gain();
      const road = filter('bandpass', 170, 0.78), roadLevel = gain();
      noise.connect(wind); wind.connect(windLevel); windLevel.connect(master);
      noise.connect(road); road.connect(roadLevel); roadLevel.connect(master);
      const impactFilter=filter('bandpass',900,1.2),impactLevel=gain(),impactPan=ac.createStereoPanner?.();
      noise.connect(impactFilter);impactFilter.connect(impactLevel);
      if(impactPan){impactLevel.connect(impactPan);impactPan.connect(master);}else impactLevel.connect(master);
      noise.start();
      // Irregular damped droplets on the visor/tank. A separate buffer keeps
      // individual ticks audible against the continuous wet tyre spray.
      const drops = ac.createBuffer(1, length, ac.sampleRate);
      const dropsData = drops.getChannelData(0);
      for (let i = 0; i < 440; i++) {
        const start = Math.floor(Math.random() * length);
        const span = 0.002 + Math.random() * 0.012;
        const freq = 720 + Math.random() * 3100;
        const force = 0.05 + Math.pow(Math.random(), 3) * 0.41;
        for (let j = 0; j < span * ac.sampleRate; j++) {
          const t = j / ac.sampleRate;
          dropsData[(start + j) % length] += force * Math.exp(-5 * t / span) *
            (Math.sin(2 * Math.PI * freq * t) + (Math.random() - 0.5) * 0.64);
        }
      }
      const rain = ac.createBufferSource(), rainLevel = gain();
      rain.buffer = drops; rain.loop = true;
      rain.connect(rainLevel); rainLevel.connect(master); rain.start();
      // The concrete roof and back wall return early reflections. The open
      // side limits the decay. Only the engine and road feed this acoustic space.
      const shedSend = gain(), shedReturn = gain();
      exhaust.level.connect(shedSend); intake.level.connect(shedSend); roadLevel.connect(shedSend);
      const reflected = filter('lowpass', 3100, 0.5);
      shedSend.connect(reflected);
      for (const [seconds, strength] of [[0.019, 0.47], [0.041, 0.29], [0.078, 0.19]]) {
        const delay = ac.createDelay(0.12), reflection = gain();
        delay.delayTime.value = seconds;
        reflection.gain.value = strength;
        reflected.connect(delay); delay.connect(reflection); reflection.connect(shedReturn);
        if (seconds > 0.07) {
          const feedback = gain();
          feedback.gain.value = 0.27;
          reflection.connect(feedback); feedback.connect(delay);
        }
      }
      shedReturn.connect(master);
      const packWave = firingWave(false);
      const pack = [0, 1, 2].map(i => {
        const osc = ac.createOscillator(), volume = gain();
        const tone = filter('lowpass', 1200 + i * 160, 0.6);
        const stereo = ac.createStereoPanner?.();
        osc.setPeriodicWave(packWave);
        osc.connect(tone); tone.connect(volume);
        if (stereo) { volume.connect(stereo); stereo.connect(master); }
        else volume.connect(master);
        osc.start();
        return { osc, tone, volume, stereo };
      });
      return { waves,model:live.model,impactFilter,impactLevel,impactPan,pack, shedSend, shedReturn, rainLevel, master, exhaust, intake, wind, windLevel, road, roadLevel };
    }

    function unlock() {
      if (!live.sound) return;
      try {
        if (!audioContext) {
          const Audio = window.AudioContext || window.webkitAudioContext;
          if (!Audio) return;
          audioContext = new Audio();
          motor = buildMotor();
        }
        if (audioContext.state === 'suspended') audioContext.resume().catch(error => report('audio resume', error));
      } catch (error) {
        // An unavailable audio device never interrupts a race.
        report('audio start', error);
      }
    }

    function beep(pitch, duration = 0.10) {
      if (!live.sound || !audioContext || audioContext.state !== 'running') return;
      const oscillator = audioContext.createOscillator();
      const envelope = audioContext.createGain();
      const t = audioContext.currentTime;
      oscillator.type = 'sine';
      oscillator.frequency.value = pitch;
      envelope.gain.setValueAtTime(0.001, t);
      envelope.gain.exponentialRampToValueAtTime(0.085, t + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.001, t + duration);
      oscillator.connect(envelope);
      envelope.connect(audioContext.destination);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
      oscillator.start(t);
      oscillator.stop(t + duration + 0.01);
    }

    function playImpact(hit) {
      if (!live.sound || !motor || audioContext.state !== 'running') return;
      const source=audioContext.createOscillator(),gain=audioContext.createGain();
      const t=audioContext.currentTime,metal=hit.type==='rail',force=hit.severity;
      source.type=metal?'triangle':'sine';
      source.frequency.setValueAtTime((metal?210:112)+force*110,t);
      source.frequency.exponentialRampToValueAtTime(metal?48:34,t+.15);
      gain.gain.setValueAtTime(.001,t);
      gain.gain.exponentialRampToValueAtTime(.18+force*.48,t+.004);
      gain.gain.exponentialRampToValueAtTime(.001,t+.24);
      source.connect(gain);
      gain.connect(motor.impactPan||motor.master);
      motor.impactPan?.pan.setTargetAtTime(hit.side*.74,t,.015);
      motor.impactFilter.frequency.setValueAtTime(metal?2200:430,t);
      motor.impactLevel.gain.cancelScheduledValues(t);
      motor.impactLevel.gain.setValueAtTime(.02,t);
      motor.impactLevel.gain.linearRampToValueAtTime((metal?.20:.13)+force*.36,t+.006);
      motor.impactLevel.gain.exponentialRampToValueAtTime(.001,t+(metal?.26:.12));
      source.onended=()=>{source.disconnect();gain.disconnect();};
      source.start(t);source.stop(t+.25);
    }

    function update() {
      if (!motor) return;
      const state = live.state, profile = live.profile, blip = live.blip;
      const t = audioContext.currentTime;
      if (motor.model !== state.motorcycle.model) {
        motor.model = state.motorcycle.model;
        motor.exhaust.osc.setPeriodicWave(motor.waves[motor.model][0]);
        motor.intake.osc.setPeriodicWave(motor.waves[motor.model][1]);
      }
      const updating = live.sound && (state.mode === 'racing' || state.mode === 'countdown');
      const set = (param, value, smooth = 0.04) => param.setTargetAtTime(value, t, smooth);
      set(motor.master.gain, updating ? 0.49 : 0);
      const shelter = state.shelter;
      set(motor.shedSend.gain, updating ? shelter : 0, 0.045);
      set(motor.shedReturn.gain, updating ? 0.67 : 0, 0.035);
      if (!updating) {motor.impactLevel.gain.cancelScheduledValues(t);set(motor.impactLevel.gain,0,.015);return;}
      if(state.impact && state.impact.id!==lastImpactSound){
        lastImpactSound=state.impact.id;
        if(state.impact.age<.18)playImpact(state.impact);
      }
      const shaft = state.rpm / 120;
      const rev = state.rpm / profile.redline;
      const speed = limit(state.speed / 250, 0, 1);
      const tcCut = state.tcActive ? 0.7 + 0.25 * Math.sin(state.time * 91) : 1;
      const load = state.crash?0:Math.max(state.throttle * (1 - Math.sin(Math.PI * state.shift) * 0.95) * tcCut, blip * 0.52);
      const cockpit = state.camera === 'cockpit';
      set(motor.exhaust.osc.frequency, shaft, 0.022);
      set(motor.intake.osc.frequency, shaft, 0.025);
      set(motor.exhaust.tone.frequency, (360 + 980 * rev + load * 1450) * profile.exhaustTone);
      set(motor.intake.tone.frequency, (540 + 1610 * rev) * profile.intakeTone);
      set(motor.exhaust.level.gain, (state.crash?.phase==='recover'?.13:cockpit ? 0.31 : 0.38) * (0.47 + 0.53 * load) * profile.exhaustGain);
      set(motor.intake.level.gain, (cockpit ? 0.33 : 0.22) * (0.28 + load * 0.72) * profile.intakeGain);
      const rain = state.weather === 'rain';
      set(motor.rainLevel.gain, rain ? (cockpit ? 0.24 : 0.14) * (1 - speed * 0.35) * (1 - 0.89 * shelter) : 0);
      set(motor.wind.frequency, 360 + 1700 * speed + (rain ? 170 : 0));
      set(motor.windLevel.gain, (cockpit ? 0.21 : 0.12) * speed * speed * (1 - 0.68 * shelter), 0.12);
      const scraping=state.barrierContact && state.impact?.type==='rail';
      const sliding=state.crash && state.crash.phase!=='recover';
      const roadTone=scraping?1650:sliding?480:(state.offroad?530:165+state.wetness*1330);
      set(motor.road.frequency, roadTone + 190 * speed);
      set(motor.roadLevel.gain, (scraping ? 0.57 : sliding ? .47 : state.offroad ? 0.42 : 0.11 + state.wetness * 0.31) * Math.sqrt(speed) +
        (state.braking ? Math.max(0, state.gripUsage - 0.8) * 0.16 : 0));
      motor.pack.forEach((voice, i) => {
        const rival = state.rivals[i];
        const gap = rival ? rival.distance - state.distance : Infinity;
        const proximity = Math.max(0, 1 - Math.abs(gap) / 85);
        set(voice.volume.gain, .19 * proximity * proximity, .075);
        if (!proximity) return;
        const across = (rival.lateral - state.lateral) * (window.ApexWorld?.roadHalf || 4.65);
        const range = Math.hypot(gap, across, 1.7);
        const radialSpeed = (rival.speed - state.speed) * gap / (3.6 * range);
        const doppler = 343 / (343 + radialSpeed);
        let gear = 0;
        while (gear < gearing.length - 1 && rival.speed > gearing[gear] * .925) gear++;
        const rpm = Math.max(1500 + Math.min(1, rival.speed / 15) * 2800, rival.speed / gearing[gear] * redline);
        set(voice.osc.frequency, rpm / 120 * doppler * (0.98 + i * .022), .05);
        set(voice.tone.frequency, 480 + proximity * (rival.braking ? 880 : 1850));
        if (voice.stereo) set(voice.stereo.pan, across / range, .06);
      });
    }

    return {unlock, beep, playImpact, update, reset() { lastImpactSound = 0; }};
  }

  return {create};
})();
