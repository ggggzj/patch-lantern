# Patch Lantern

A visiting lighting crew has one job before doors open. Fix the DMX patch with the fewest trips to readdress fixtures. A local Knolo pack supplies the venue holds, fixture widths and changeover rules.

**Try it offline.** Download [desk.html](desk.html) and open the file in a browser. Lock Amber, then reset and switch Dawn from Compact 8 to Pixel 12. The worksheet uses a snapshot from the verified run. It sends no requests or lighting commands.

![Editable guest list with the Amber conflict, proposed call sheet and two slot maps](preview.png)

## Reproduce from source

Use Node 22 or 24 and npm. The install is the only step that needs the registry. No global CLI, API key or model is required.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run verify
npm run plan -- cases/tour.json
```

The [tour](cases/tour.json) requests Amber at 11–18. It hits house slots 9–12 and Blue at 13–16. Moving Amber to the nearest free run at 13 would push Blue to 21. **Start Amber at 1** and the other three units can stay put.

| Case | Expected result |
|---|---|
| [Changeover](evidence/tour.plan.json) | Readdress Amber only. Starts are 1, 13, 25, 505. |
| [Wider mode](evidence/wide.plan.json) | Dawn now ends at 516. Move it to 501–512 as well. |
| [Locked](evidence/lock.plan.json) | Amber cannot leave the house hold. Withhold every universe. |
| [No room](evidence/jam.plan.json) | Blue needs 12 slots. The earliest ordered prefix leaves no room for locked Cove at 21. |
| [Ready](evidence/clean.plan.json) | Zero moves. Dawn ends exactly at 512. |

## What Knolo contributes

[Five original cards](cards/) are the only build inputs. The [loader](src/book.js) builds a fresh V5 image with `@knolo/box@0.1.2`, checks it byte for byte and mounts the distributed [image](evidence/lantern.v5) with `@knolo/mcp@0.2.4` over stdio. It runs one unique whole-word search per card, reads the object with `knolo_get` at that root and parses its DATA line. Only after checking the receipts does it pass those values to the planner. The live path never reads planning rules from the worksheet.

| Pin | Value |
|---|---|
| SHA-256 | `b5bd374a5568a86dca8d2f1166907e9c59f8903872440bf962f174c6520bbf3a` |
| stateRoot | `sha256-87a0571118297e9ecd59f8d7448ca14bc79da83d6a38e46e9e491f4723379263` |

Every card has a [portable receipt, verify output and cite output](evidence/). For example, replay [LanternVenue](evidence/venue.receipt.json) with the pinned CLI 6.2.11.

```sh
./node_modules/.bin/knolo receipt verify evidence/venue.receipt.json --pack evidence/lantern.v5
./node_modules/.bin/knolo receipt cite evidence/venue.receipt.json --pack evidence/lantern.v5
```

[Verify output](evidence/venue.verify.json) · [Citation](evidence/venue.cite.json) · [Source](cards/venue.md) · [Policy](evidence/policy.json)

A receipt checks retrieval integrity. It cannot establish the accuracy of a house rule or the optimality of a plan. Fresh receipt IDs and timestamps vary. Verification checks the saved and fresh queries against the live plan root, result root and object ID. It also compares the saved CLI outputs, all five decisions and the generated worksheet.

The [second-room test](test/room.test.js) adds a single house hold at 1 in a temporary copy, rebuilds, remounts and repeats the search. The same tour now needs two moves. Its new receipt verifies and the original receipt fails against the new image. [Other tests](test/) swap two valid receipts, change a query and flip an image byte.

## Use your own rows

Copy [tour.json](cases/tour.json). Supply 1–512 rows in desired order. Each needs a unique ID of 1–32 ASCII letters, digits, hyphens or underscores starting with a letter or digit, an integer universe, a mode from [the book](cards/modes.md), an integer start from 1 to 512 and a boolean lock. Run `npm run plan -- your-file.json`. Read `.local/plan.json` for the sheet and evidence references. Exit code 2 means no complete layout fits. Invalid input stops the run.

[The solver](src/plan.js) scans each universe independently. Placing each fixture as early as allowed gives a feasibility check. Any later placement can only shrink the room left for later rows. A suffix dynamic program then compares skipping a slot with starting a fixture there. One move costs more than all possible address shifts combined. A tie favors the earlier start. Time and space for placement scale with fixture count times 512. The separate conflict report checks pairs. [The exhaustive oracle](test/plan.test.js) checks every two-fixture layout in a five-slot room with widths one or two, all lock settings, requests and house masks.

To adapt the pack, edit the venue or mode cards and the example rows in a fork. Keep each card short with one DATA line. Run `npm run record` to replace the example evidence and worksheet. Update the tests, screenshot, displayed pin and tour-specific text for your new scenario. Never publish private show files. A record run indexes only the five Markdown cards.

## Scope and attribution

Fictional training inventory and venue. The [ETC patching guide](https://www.etcconnect.com/webdocs/controls/hog/html/en/sect-patching_fixtures.htm) gives background on DMX addressing. This desk assumes one contiguous footprint per fixture, one-based slots, no shared addresses and a fixed running order. Confirm actual mode widths with the equipment operator.

[Knolo Challenge #294](https://github.com/HiveForensics-AI/knolo-core/issues/294) · Lane 3 · Entrant [@ggggzj](https://github.com/ggggzj) · [Apache-2.0](LICENSE)

OpenAI Codex produced and tested this submission on the entrant's behalf. The fixture data, cases and house rules were created for this demo.
