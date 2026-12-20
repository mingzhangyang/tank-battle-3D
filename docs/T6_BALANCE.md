# T6 campaign balance

Clay Citadel previously put the player directly in the main firing lane behind a pair of brick walls. Holding fire without steering destroyed 10 of 12 enemies. Starting two tiles east and opening the row immediately above the depot gives the player a choice of flanks from the first tick. The depot retains its two side walls. Enemy health, speed, firing rates, warning times and mission deadlines are unchanged.

## Input probes

Run `npx vitest run tests/acceptance-probes.test.ts`. Each comparison covers 450 runs, with seeds 1–20 for idle, random and stationary fire, and 1–30 for direct pursuit on each of five boards. The baseline was `fd6b48b`. All runs terminated before the 15-minute cap, with no collision or enemy accounting failures.

Mean enemies destroyed per run, in campaign order

| Input | Meadow | River | Citadel | Locks | Relay |
| --- | ---: | ---: | ---: | ---: | ---: |
| Idle | 0 | 0 | 0 | 0 | 0 |
| Random steering and fire | 0.85 | 1.05 | 0.80 | 0.90 | 1.05 |
| Stationary north fire | 3 | 4 | 3 | 2 | 5 |
| Direct pursuit | 1 | 1 | 1 | 3 | 3 |

Only Citadel changed. Its previous random and direct pursuit means were 0.60 and 3. Direct pursuit can get stuck steering into cover. The deterministic controller often repeats the same result across seeds. These counts measure behavior under specific inputs and cannot estimate human difficulty.

## Moving defense

Run `npx vitest run tests/campaign-regression.test.ts`. One regression holds fire at each spawn. A second carries the previous stage's remaining lives and score across all five fields using the production seeds. It tracks the southernmost enemy from a patrol lane and sidesteps incoming shells on Meadow and Citadel. On Locks it crosses the rear row to defend the depot. It uses only player movement and fire.

| Field | Ticks at 60 Hz | Defeated | Lives left | Depot HP | Cumulative score |
| --- | ---: | ---: | ---: | ---: | ---: |
| Meadow Depot | 2642 | 12 | 3 | 3 | 2200 |
| River Crossing | 2553 | 12 | 3 | 3 | 4400 |
| Clay Citadel | 2685 | 12 | 3 | 2 | 6600 |
| Twin Locks | 3300 | 11 | 3 | 2 | 8475 |
| Iron Relay | 3033 | 12 | 1 | 3 | 10875 |

The replay establishes a playable route. Human playtests still need to check how quickly players discover the Citadel crossing and whether two-thumb steering leaves enough time to dodge on Iron Relay.
