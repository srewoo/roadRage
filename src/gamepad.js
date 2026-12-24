/* Standard-mapping game controller polling. Updates the engine's pad record in
   place once per browser frame; the simulation only ever reads that record. */
window.ApexGamepad = (() => {
  'use strict';
  const limit = (v, low, high) => Math.max(low, Math.min(high, v));
  const report = (scope, error) => window.ApexLog?.warn(scope, error);

  function poll(pad, controlPrefs, menuOpen, shiftGear) {
    if (menuOpen) {
      Object.assign(pad, { armed: false, steer: 0, gas: 0, brake: 0, up: false, down: false });
      return;
    }
    let controller;
    try {
      controller = Array.from(window.navigator?.getGamepads?.() ?? []).find(p => p?.connected && p.mapping === 'standard');
    } catch (error) {
      // Gamepads can be unavailable in an embedded browser.
      report('gamepad', error);
    }
    if (!controller) {
      if (pad.id) Object.assign(pad, { id: '', armed: false, steer: 0, gas: 0, brake: 0, up: false, down: false });
      return;
    }
    const id = controller.index + ':' + controller.id;
    if (pad.id !== id) { pad.id = id; pad.armed = false; }
    const dead = controlPrefs.deadzone;
    const axis = controller.axes[0] || 0;
    const value = i => limit(controller.buttons[i]?.value || 0, 0, 1);
    const gas = value(7), brake = value(6), up = value(5) > 0.5, down = value(4) > 0.5;
    if (!pad.armed) {
      pad.gas = pad.brake = pad.steer = 0;
      pad.up = up; pad.down = down;
      pad.armed = gas < 0.04 && brake < 0.04 && Math.abs(axis) < dead && !up && !down;
      return;
    }
    pad.steer = limit(Math.sign(axis) * limit((Math.abs(axis) - dead) / (1 - dead), 0, 1) * controlPrefs.sensitivity, -1, 1);
    pad.gas = gas < 0.025 ? 0 : gas;
    pad.brake = brake < 0.025 ? 0 : brake;
    if (up && !pad.up) shiftGear(1);
    if (down && !pad.down) shiftGear(-1);
    pad.up = up; pad.down = down;
  }

  return {poll};
})();
