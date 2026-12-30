# Scoring — in plain words

The tables are data: `src/scoring/football.json` and `src/scoring/soccer.json`.
This page explains them. Points are never forecast here; the sim plays a
fixture and these tables score what happened.

## Football (PPR style — one point per reception)

**Passing:** 1 point per 25 passing yards (0.04 per yard) · a passing
touchdown is 4 · an interception thrown is −2.
**Rushing:** 1 point per 10 rushing yards (0.1 per yard) · a rushing
touchdown is 6.
**Receiving:** 1 point per reception · 1 point per 10 receiving yards ·
a receiving touchdown is 6.
**Turnovers:** a lost fumble is −2.
**Defence (individual):** a tackle is 1 · a sack is 2 · an interception
caught is 3 · a fumble recovered is 2 · a defensive touchdown is 6.

## Soccer (FPL-like)

**Playing:** 2 points for playing 60 minutes or more · 1 point for playing
at least one minute but under 60.
**Goals:** a forward's goal is 4 · a midfielder's is 5 · a defender's or
goalkeeper's is 6.
**Assists:** 3 each.
**Clean sheets** (your team conceded none while you played): goalkeeper
and defenders 4 · midfielders 1 · forwards 0.
**Conceding:** goalkeepers and defenders lose 1 point for every full 2
goals the team lets in.
**Saves:** the goalkeeper scores 1 point per full 3 saves.
**Cards:** a yellow card is −1 · a red card is −3.
