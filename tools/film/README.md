# Films

Short photoreal clips of the athletes, generated with LTX on a rented GPU from each athlete's own portrait. Watch cuts to them at the finish of a goal, a save or a run, and profiles show them in place of the still.

1. Start `fv-serve` on a RunPod RTX PRO 6000 (see `tools/motion/README.md`) with the LTX model.
2. `FILM=out MOTION=folder-with-key PORTRAITS=folder python3 film.py send https://POD-8000.proxy.runpod.net okafor-strike` then `film.py collect URL`. About 35 seconds of GPU time a clip.
3. Pick the good take by eye. The model starts on the portrait and hard-cuts to the action, so trim the first 1.2 to 2 seconds.
4. `python3 unbrand.py IN.mp4 web/public/films/ID-ACT.mp4 START SECONDS` trims, removes stray maker's marks from dark kit, and encodes at 720 wide.
5. Add the clip to `FILMS` in `web/src/lib/films.ts`.

What goes wrong, and rejects a take: a second ball, a number that changes, a real brand on the kit, an opponent in garbled lettering. In the prompt, describe her and the ball only. Asking for opponents or white kit brings in real teams.
