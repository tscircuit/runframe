# Saved simulation results

`simulation-results.json` preserves the voltage/current transient, AC decade sweep, and DC operating-point inputs used by [tscircuit/simulation-charts-viewer](https://github.com/tscircuit/simulation-charts-viewer/tree/bcbacdbd8d5ecb126c65f5c107631faa9a944912/examples/data/circuit-to-svg).

These inputs originate from [tscircuit/circuit-to-svg](https://github.com/tscircuit/circuit-to-svg/tree/8c0c6c67833fcb74fab0f2fc0626b87a59f4fd4b), revision `8c0c6c67833fcb74fab0f2fc0626b87a59f4fd4b`: `tests/sim/simulation-graph.test.ts` and `tests/fixtures/non-transient-simulation-results.ts`. Values, IDs, timing, colors, and labels are unchanged. The fixtures run from saved results without a local file API or a SPICE service.

`multi-probe-simulation.json` preserves the four-probe data from the same pinned upstream revision's `tests/sim/simulation-graph-four-channel-example.test.tsx`: VO, L1, L2, and IL. The scope case retains the original display transforms. The graphs variant omits scope traces and adds canonical probe-ID references to show three voltage probes and one current probe in separate plots. Original samples, timing, units, names, and colors are retained; the placeholder schematic is omitted.

Upstream license (ISC):

Copyright: tscircuit contributors.

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
