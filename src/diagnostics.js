/* Non-fatal failure reporting. Storage, audio and controller errors never stop
   a ride, so each distinct failure is written to the console once: often enough
   to diagnose a lost save, never often enough to flood a 60 Hz loop. */
window.ApexLog = (() => {
  'use strict';
  const seen = new Set();

  function warn(scope, error) {
    if (seen.has(scope)) return;
    seen.add(scope);
    if (typeof console !== 'undefined') console.warn('[roadRage] ' + scope, error);
  }

  return {warn};
})();
