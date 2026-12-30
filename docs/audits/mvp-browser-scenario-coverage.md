# BJJ Decision Lab Browser Scenario Coverage

**Result:** 20 core Playwright tests passed, with no skips, failures or flaky retries. One additional isolated fixture test passed and covers both dynamic knowledge propagation and deprecation. All 18 acceptance scenarios from the closure request are mapped below.

The core suite runs against the isolated Docker preview database. The fixture suite creates temporary DRAFT knowledge and a deprecated option in a separate test database, verifies the result in the browser, then restores its test data. It does not mutate the original development database or the canonical curriculum.

## Traceability matrix

| # | Required scenario | Persistent browser test | Observable assertion | Result |
|---:|---|---|---|---|
| 1 | Closed guard → hip bump → kimura | `movement chain opens from closed guard and can be reset` (`movement.spec.ts`) | Selects backward-weight reaction, hip bump and posted-hand response; reaches Kimura control. | PASS |
| 2 | Closed guard → triangle → armbar | `closed guard triangle links to armbar control and a terminal outcome` | Reaches triangle control, armbar control and terminal armbar outcome. | PASS |
| 3 | Defensive recovery from bottom side control | `bottom side control and bottom mount offer defensive recovery paths` | Hip frame reaction selects side-control escape and reaches half guard. | PASS |
| 4 | Defensive recovery from bottom mount | `bottom side control and bottom mount offer defensive recovery paths` | Underhook reaction selects elbow-knee escape and reaches half guard. | PASS |
| 5 | Top half guard → side control → mount | `top half guard can progress to side control and mount` | Knee-line clearance reaches side control, then mount. | PASS |
| 6 | Back-control retention, attack and recovery | `back control retains a cycle, separates choke setup from completion, and offers mount`; `back-control defender protects the neck before recovering guard`; `back-control attacker can reset after chest-to-back connection is lost`; `back-control defender recovers when mount-transition space opens` | Attacker retains control, enters choke control, transitions to mount or resets after control loss; defender protects neck, addresses mount transition and recovers guard. | PASS |
| 7 | Legitimate cyclic movement chain | `back control retains a cycle, separates choke setup from completion, and offers mount` | Retention returns to the same back-control state; history contains the repeated state as a new step. | PASS |
| 8 | Completed submission terminal state | `terminal submission outcome is identified in Movement Explorer`; triangle/armbar and back-control tests | Terminal outcome message appears after completed submission; control state is shown as nonterminal. | PASS |
| 9 | Nonterminal state with incomplete curriculum | `incomplete nonterminal states are labelled honestly` | Open-guard bottom reports no documented transitions without calling the state terminal. | PASS |
| 10 | Backtracking and choosing an alternative reaction | `backtracking to a prior state allows choosing a different reaction` | Navigates from Kimura back to hip-bump attempt, chooses forward-drive reaction and reaches closed guard. | PASS |
| 11 | Movement history and reset | `movement chain opens from closed guard and can be reset`; history unit tests | Reset returns to initial closed guard; history selection and truncation support subsequent alternatives. | PASS |
| 12 | Graph neighborhood expansion | `graph explorer expands outgoing and incoming neighborhoods` | Both-direction neighborhood renders state nodes and contextual transition counts. | PASS |
| 13 | Graph branch collapse | `graph branch expansion and collapse preserve the root neighborhood` | Opens then collapses a branch; root remains and branch count changes as expected. | PASS |
| 14 | Transition inspection | `graph transition inspection links back into movement exploration` | Selected edge opens transition details including execution notes and links into Movement Explorer. | PASS |
| 15 | Parallel graph transitions | `graph keeps parallel transitions as distinct edges` | Two transitions between the same states remain separately addressable by transition ID. | PASS |
| 16 | Dynamic knowledge propagation from canonical files through Neo4j and GraphQL | `imported fixture knowledge appears and a deprecated option disappears` (`dynamicKnowledge.spec.ts`) | Fixture importer adds a temporary decision; the browser sees/selects it via GraphQL and records history. | PASS |
| 17 | Deprecated content disappears from ordinary exploration | `imported fixture knowledge appears and a deprecated option disappears` | After fixture reimport/deprecation, the prior rear-naked-choke option is absent in ordinary state exploration. | PASS |
| 18 | Backend failure and frontend error presentation | `frontend presents an API failure with an accessible error message` | A mocked 503 renders a role=alert message indicating graph load failure. | PASS |

## Additional browser checks

The two additional core tests cover axe scans and keyboard navigation. The scan test evaluates Movement Explorer, Graph Explorer, Position Library and Technique Library at 1440×900, 1280×800 and 390×844; it records 12 scans, zero axe violations and no horizontal overflow. Keyboard navigation reaches labelled navigation and theme controls with visible focus.

The complete Playwright summary is [browser-e2e-results.json](artifacts/final-acceptance/browser-e2e-results.json). The fixture output is [browser-fixture-results.txt](artifacts/final-acceptance/browser-fixture-results.txt), and scan findings are [accessibility-axe-report.json](artifacts/final-acceptance/accessibility-axe-report.json).
