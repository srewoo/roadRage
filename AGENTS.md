# RoadRage

A playable Three.js motorcycle road racing simulator.
The visual benchmark is real helmet-camera racing footage.

## Communication

- Keep responses short and direct. Explain decisions only when asked.
- Be honest about limitations, uncertainty and quality gaps.
- Challenge assumptions when the evidence warrants it.

## Engineering

- Use the simplest implementation that fully achieves the requested result.
- Avoid unnecessary abstractions, dependencies and speculative features.
- Stay within the requested scope. Make implementation decisions independently.
- Prefer solving root causes over applying workarounds.
- Preserve existing functionality and visual quality.

## Realism

- Visual fidelity, physical credibility and natural movement are the highest priorities.
- Use real-world references to guide geometry, scale, materials, lighting and motion.
- Every movement must have a believable physical cause.
- Rider, motorcycle, suspension and camera movements must respond coherently to each other.
- Keep physics and animation independent of frame rate.
- Maintain consistent quality across the entire environment.

## Performance

- Never reduce resolution or visual quality to improve FPS.
- Optimize based on measured bottlenecks. Let FPS vary with hardware.

## Verification and Iteration

- Use the integrated browser to inspect and test the actual experience.
- Evaluate visual quality both in motion and in individual frames.
- Compare results against references and identify concrete discrepancies.
- Fix discrepancies, test again and repeat until the requested quality is achieved.
- If an approach fails, investigate and try another within scope.
- A successful build or working first implementation is insufficient.
- Verify that changes introduce no regressions before declaring completion.
- If genuinely blocked, report the specific blocker and remaining work.