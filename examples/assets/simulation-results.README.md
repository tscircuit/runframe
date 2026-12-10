# Saved simulation results

`simulation-results.json` preserves the voltage/current transient, AC decade sweep, and DC operating-point inputs used by [tscircuit/simulation-charts-viewer](https://github.com/tscircuit/simulation-charts-viewer/tree/bcbacdbd8d5ecb126c65f5c107631faa9a944912/examples/data/circuit-to-svg).

These inputs originate from [tscircuit/circuit-to-svg](https://github.com/tscircuit/circuit-to-svg/tree/8c0c6c67833fcb74fab0f2fc0626b87a59f4fd4b), revision `8c0c6c67833fcb74fab0f2fc0626b87a59f4fd4b`: `tests/sim/simulation-graph.test.ts` and `tests/fixtures/non-transient-simulation-results.ts`. Values, IDs, timing, colors, and labels are unchanged. The fixtures run from saved results without a local file API or a SPICE service.

`multi-probe-simulation.json` preserves the four-probe data from the same pinned upstream revision's `tests/sim/simulation-graph-four-channel-example.test.tsx`: VO, L1, L2, and IL. The scope case retains the original display transforms. The graphs variant omits scope traces and adds canonical probe-ID references to show three voltage probes and one current probe in separate plots. Original samples, timing, units, names, and colors are retained; the placeholder schematic is omitted.

Upstream license (ISC):

Copyright: tscircuit contributors.

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## Native ngspice showcases

The three `*-simulation.json` recordings contain the saved native ngspice sample times, readings, and matching schematics. The original [SPICE decks](https://github.com/tscircuit/runframe/blob/5d3a0f187988fd881a4010ed057742a482fe56d9/scripts/generate-simulation-showcases.tsx) and [source circuits](https://github.com/tscircuit/runframe/blob/5d3a0f187988fd881a4010ed057742a482fe56d9/examples/assets/simulation-showcase-circuits.tsx) are preserved in commit `5d3a0f18`. Opening a fixture does not run a solver.

| Recording | Model | Saved samples |
| --- | --- | ---: |
| `buck-converter-simulation.json` | Averaged 12 V → 3.3 V buck with 22 µH / 220 µF output filter, winding resistance, capacitor ESR, soft start, and a 1 A load pulse from 4–6 ms. This is an averaged converter, not a TI vendor model or a switching-ripple simulation. | 4,227 |
| `rc-low-pass-simulation.json` | 1 kΩ / 100 nF low-pass with a 1 V AC input, swept from 10 Hz to 1 MHz at 40 points per decade. | 201 |
| `digital-channel-simulation.json` | 400 Mbps PRBS7 stimulus through an 80 mm 50 Ω ngspice LTRA line, with a 22 Ω source, 1 kΩ receiver, and 3 pF load. This is a defined line model, not extracted PCB geometry or an IBIS simulation. The eye uses the actual receiver recording. | 16,545 |

Captured with ngspice 44.2. Circuit JSON times are milliseconds; AC frequency coordinates remain hertz. The original circuit-to-svg regression cases above remain unchanged.
