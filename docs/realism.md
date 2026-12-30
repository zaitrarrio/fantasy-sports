# How real the match looks

Measured by `task realism` on 40 matches (seed `thirtythird`), at phone and desktop size. Do not edit by hand.

| Area | Target | Before | Now | | Worst example |
| --- | --- | --- | --- | --- | --- |
| Sharpness | Open play: players with at least 1 film pixel per screen pixel (99.5%) | 99.97% | 99.97% | pass |  |
| Sharpness | Close-ups, replays, behind goal: at least 0.9 (99.5%) | 99.94% | 99.94% | pass |  |
| Edges | Clips with no green or magenta fringe | 100% | 100% | pass |  |
| Edges | Clips where no arm or leg is see-through | 99.9% | 99.9% | pass |  |
| Edges | Clips with no hand, foot or hair cut off | 98.1% | 98.1% | pass |  |
| Edges | Clips where dark boots stay boots, not the colour of the kit | 100% | 100% | pass |  |
| Edges | Clips whose outline does not flicker | 98.8% | 98.8% | pass |  |
| Smoothness | Running: a new picture on every frame at 60 a second (95%) | 96.95% | 96.95% | pass |  |
| Smoothness | Strides that loop without a hitch | 99.7% | 99.7% | pass |  |
| Feet | Planted foot slides less than 4 cm (99%) | 99.61% | 99.61% | pass |  |
| Feet | Stride length within 10% of a real one (99%) | 99.19% | 99.19% | pass |  |
| Joins | Clip changes with no pop, jump or mirror flip (99%) | 99.72% | 99.72% | pass |  |
| Viewing angle | Filmed within 25° of the true angle (95%) | 88.66% | 88.66% | **fail** | vasquez/turn is 134° seen as 46° the wrong way round; phone, `thirtythird1` week 2 match 2, moment 3 at 5.09 s |
| Viewing angle | The same, only players on the move, whose direction shows (95%) | 91.52% | 91.52% | **fail** | ashford/joy runs at 130° seen as 50° the wrong way round; phone, `thirtythird16` week 7 match 1, moment 4 at 9.12 s |
| Body movement | Top speed, 9 m/s at most | 8.91 m/s | 8.91 m/s | pass |  |
| Body movement | Speeding up, 7 m/s² at most | 6.92 m/s² | 6.92 m/s² | pass |  |
| Body movement | Braking, 8 m/s² at most | 7.83 m/s² | 7.83 m/s² | pass |  |
| Body movement | Turning, 8 m/s² at most | 7.82 m/s² | 7.82 m/s² | pass |  |
| Contact | Strikes and saves: ball within 10 cm of the foot, head or hands, same frame | 100% | 100% | pass |  |
| Contact | Ball never inside a body, post or net | 100% | 100% | pass |  |
| Ball | Ball obeys gravity, drag, spin, bounce and rolling (99.9%) | 99.95% | 99.95% | pass |  |
| Light | Boots on the turf within 4 cm, where her shadow starts (99%) | 99.89% | 99.89% | pass |  |
| Light | Player brightness and color against the pitch | 100% | 100% | pass |  |
| Speed | Most texture memory in one scene, film and stadium, phone (under 350) | 338.5 MB | 338.5 MB | pass |  |
| Speed | The same on desktop | 712.8 MB | 712.8 MB | pass |  |
| Speed | Film needed before kick-off (under 9 for 5 s at 20 Mbps) | 4.4 MB | 0.9 MB | pass |  |
| Speed | Player logic per frame, this machine | 0.11 ms | 0.12 ms | pass |  |

## Rounds

0. Before any change: 5 of 22 pass
1. Rounds 1 and 2: full-size film, real ball, real legs, smoother strides, cameras that suit the film: 19 of 24 pass
2. After looking at the strips: numbers read right when mirrored, the shooter steadies herself, no ghosts between clips: 19 of 24 pass
3. After an independent review: right way round, no floating keepers, boots kept, saves at full speed first, shadows, crowd: 20 of 26 pass
4. The same on other matches: 21 of 26 pass
5. After a second review: feet hold while she stops, falls and jumps cut again, the ball stays in the picture, tackles side by side: 22 of 26 pass
6. After a third review: pictures between film frames drawn by a trained network, players stop in a step, phone replays show the whole play: 24 of 27 pass
7. Fouls staged again when someone crosses the ball: 25 of 27 pass
8. After a fourth review: a drawn step between running and standing, kicks that go where the ball goes, a third as many sudden turns: 25 of 27 pass
9. After a fifth review: the boot meets the ball in front of her, tacklers slide clear of each other, bookings shown once she is on her feet: 24 of 27 pass
10. After a fifth review: the boot meets the ball in front of her, tacklers slide clear of each other, bookings shown once she is on her feet: 25 of 27 pass
11. After a fifth review: the boot meets the ball in front of her, tacklers slide clear of each other, bookings shown once she is on her feet: 25 of 27 pass
12. After a sixth review: keepers dive from standing, meet the ball with their hands and stay where they land; saves are scored now too: 24 of 27 pass
13. Keepers: 24 of 27 pass
14. Keepers: 25 of 27 pass
15. After: 25 of 27 pass
16. After a seventh review: boots nearer the camera are no longer cut off by the grass, Adeleke's hair is whole again, and the final whistle no longer looks like a kick-off: 25 of 27 pass
17. After: 24 of 27 pass
18. After: 25 of 27 pass
19. Round 3: new shots for stopping, starting, turning, walking, dribbling, passing, low saves, side-steps, celebrations and every running angle: 25 of 27 pass
20. After the ninth review: shadows in one piece, no see-through doubles, nobody runs across a keeper on the ground, fewer changes of side close to the camera: 25 of 27 pass
21. Performance: the next moment is planned ahead, film opens in a background worker, each clip's small pictures are a file part of their own; the movement is unchanged, and so are the pictures but for stray blue dots on see-through edges, now gone: 25 of 27 pass
