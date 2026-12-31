# The game loops

How the week, the season and the career fit together. `DESIGN.md` describes the systems;
this file says what they are *for*. A new feature has to feed one of these loops.

## 0. What was wrong (measured before the change)

Playtest bot, Sandbox Normal, 6 stations, 8 years:

| Finding | Number | Why it matters |
|---|---|---|
| The same side won a slot two weeks running | 93–95% | Airing had no luck and no answer: *Air week* was a button, not a verb |
| Local weeks with nothing new to decide | 42% | Dead time at the start of the game |
| Cash at National, year 4 → year 8 | $3M → $75M | **Dead resource**: affiliates were the last thing to buy |
| Reputation at National | stuck at 98–100 | **Dead resource**: it only opened licenses |
| Next milestone after National (week 125) | the crown, week 355 | More than four years of the same week: a **treadmill** |
| Mission stars | open the next mission, nothing else | No career: a second station played like the first |

**After** (same bot, same 6 stations): cash at year 8 averages $14M and reputation moves between
about 20 and 100, so both are being spent. National comes at week 156–261 and the crown at week
221–386 (6 of 6), with a season goal every 13 weeks on the way. The bot only plays by simple
rules; these numbers show the systems hold, not that they are fun. That needs people.

## 1. Core loop (one week, about a minute)

> **Program** a slot against a rival you can see → **win** it for viewers, cash and reputation →
> **spend** them on better shows and on *plays* → rivals **answer** in the slots you won.

**Core verb: program** (put a show in a time slot). It feels good on its own because it is a
small bet: you see the rival's show, move yours, watch the odds change, then see if you were right.

- **Odds.** Every slot shows the chance to win it. The forecast uses the same code as the airing.
- **Luck.** Each show has a better or worse week (±20%), so close calls are real.
- **Lanes.** Nobody else airs your genre: *open lane*, +12%. A rival does: *head-to-head*, −5%
  if your show is the stronger, −28% if not. The best show for a slot depends on what is
  against it, so sorting by quality is not enough.

**Testable alone:** *Rehearsal* on the title screen. Ten finished shows, two rivals, 13 weeks. No
studio, packs or rewards. If that isn't fun for five minutes, fix the verb before adding anything.

Measured in Rehearsal (78 slots over 13 weeks): random placing wins 29, set-and-forget 31, best show
first 41, reading the odds 44, odds plus plays 49. About 30% of slots are close calls. The first
version failed this test: random placing won 60 of 78, so luck, lanes and rivals were retuned.

## 2. Session loop (one season = 13 weeks, 10–20 minutes)

| | |
|---|---|
| **Start: the Upfront** | Choose 1 of 3 **pledges** to advertisers, and which **playbook** cards to use this season |
| **Goal** | 1, 2 or 3 stars on the pledge |
| **Middle** | 13 weeks of the core loop; rivals move, plays run out, shows end |
| **End: the season report** | Stars, slots won, upsets, money, and one new playbook card. A clear place to stop |

Seasons are the calendar quarters, so sweeps, fall premieres and awards land differently in each.
Beginner missions have no seasons: they teach the verb first.

## 3. Meta loop

**Inside a station:** the playbook. Its cards are new verbs and new rules, not bonuses.
Only 2 (Local), 3 (State) or 4 (National) can be in use, so a bigger collection means more
*ways to play*, not more power.

**Across stations:** mission stars open **founders** for campaign and Sandbox stations. Each starts
with a different playbook card and a handicap, so week 1 is already a different game.

## 4. Economy

| Resource | Kind | Faucets | Sinks |
|---|---|---|---|
| **Cash** | soft | ads, sponsors, pledges | shows, packs, rooms, licenses, affiliates, rights; **Event Night**, **Raid** (its price climbs within a season) |
| **Reputation** | scarce | winning slots, critics, awards, kept pledges | license requirement; **plays**; broken pledges; weekly fade |
| **Episodes** | scarce, per show | a finished season | one per airing; **two** on an Event Night |
| **Novelty** | per show | new season, twist, rest | airing, copies |
| **People's uses** | scarce | people packs, Business Cards | one per show |
| **Plays per week** | scarcest | 1 / 2 / 3 by tier | any play |
| **Playbook cards** | permanent | season reports | limited places: using one leaves another out |
| **Stars** | career | missions | none: a threshold, not a currency, so it can't pile up unused |

The key tension: **reputation is both the ticket to the next license and the fuel for plays.**

## 5. Progression

| | Vertical (power) | Horizontal (options) | How it feels |
|---|---|---|---|
| **Early** (Local) | first shows, second room | 6 slots, 1 play, 2 cards | Every slot matters. Pick your fights |
| **Mid** (State) | advanced shows, 15 slots | 2 plays, 3 cards, blocks to build | You can't win everywhere: choose where |
| **Late** (National) | AAA shows, affiliates | 3 plays, 4 cards, raids | Three rivals with tactics. Cash buys fights, not safety |

### Playbook cards

| Card | Type | What changes |
|---|---|---|
| **Event Night** (starter) | play | Two episodes in one night, +35% appeal. Costs cash |
| **Live Special** | play | A huge swing either way: turns a long shot into a gamble |
| **Spoiler** | play | The strongest rival there loses 25%. It *will* hit back |
| **Marathon** | play | The show also fills the next slot; the one there rests |
| **Raid** | play | Buy the rival's show out of the slot. Each raid in a season costs more |
| **Rerun Kings** | rule | Reruns draw far better, but premieres get no boost |
| **Slow Burn** | rule | Winners keep their novelty; losers lose twice as much |
| **Theme Nights** | rule | Same genre back to back: big lead-in. Mixed: none |
| **House Specialty** | rule | Your most-aired genre is stronger, the others weaker |
| **Counter-programmer** | rule | Open lanes are worth far more; head-to-heads always hurt |

## 6. Escalation

Rivals learn **tactics** instead of getting bigger numbers. After a season of 2+ stars one rival
learns one; after a failed pledge one forgets one. Every tactic is announced and has an answer:

| Tactic | Tell | Answer |
|---|---|---|
| **Copycat** | takes your genre in your best slot | change genre; its copy is a weaker show |
| **Sweeps stunts** | stronger prime time in sweeps months | give it up, or save a play for it |
| **Spoilers** | names the slot it will hit this week | move the show it is aiming at |

## 7. The choice in every cycle

- **Week:** where to spend the week's play, and whether to answer a rival or let the slot go.
  A play now is reputation you won't have for the license.
- **Season:** the pledge and the loadout are fixed until the report.
- **Season end:** one card out of two to four.
- **Career:** who founds the next station.

## 8. Feedback for the core verb

Built: odds on every slot and every candidate show, a slot that snaps and pops when set, a short
buzz on phones, the reason under the odds (*open lane*, *head-to-head*), an **UPSET** stamp when a
win was unlikely, and pledge progress in the weekly results. Reduced motion is respected.

Required, not built: **sound**. The game has none; a thunk for placing and a sting for an upset
come first.

## 9. Why start a second session

1. The report ends with the next Upfront: three new pledges are already on the table.
2. A new playbook card that hasn't been used yet.
3. A rival that just learned a tactic, by name.
4. Best season so far, to beat.
5. The next founder and how many stars away it is.

## 10. Watch list

- **The crown** used to need 26 weeks *in a row* at #1 in prime time. With luck in every slot that
  punished one bad roll, so a week off the top now takes one back instead of starting over.
- **Pledges and the bot.** Taking the first pledge offered and never chasing it, the bot breaks
  about a third of them. If real players break more than that, lower the first star.
- **Slot-filling at National.** 20 slots is a lot of tapping. If odds are ignored there, add an
  "arrange for me" that is good but not best.
- **After the last card** (about 9 good seasons) the report has no card to give. The next
  addition should be more rules, not more plays.
- **Critics' score** feeds reputation and awards only. Fine, as long as reputation has sinks.

## 11. Building it: data and steps

**Data in the save** (`src/engine/types.ts`, save version 18; older saves are upgraded on load):

| Field | Holds |
|---|---|
| `founder` | who started the station |
| `playbook { owned, active }` | cards collected, cards in use this season |
| `plays [{ slot, card, showId, rep, cash }]` | this week's plays and what they cost, so they can be refunded |
| `season { no, startAt, endsAt, aired, offers, pledge, targets, count, … }` | the running season |
| `seasonReport`, `bestSeason`, `seasonCount` | the report waiting to be read, and the record |
| `Rival { tactics, threat, provoked, moved }` | what each rival knows and has announced |
| `SlotResult { odds, lane, play, upset }` | what the results screen needs |

Mission stars stay in the profile, outside any station. Unlocks (cards, pledges, tactics, founders)
are plain tables in `src/engine/data/playbook.ts`: adding one is a row, plus one line where a rule applies.

**Where each loop lives**

| Loop | Engine | Screen |
|---|---|---|
| Week | `contest.ts` (odds and airing share it), `playbook.ts` | Guide, weekly results |
| Season | `season.ts` | Season sheet, season report, bar on Home and Guide |
| Career | `mission.ts`, founders in `game.ts` | title screen, mission and Sandbox sheets |

**Order it was built in:** 1. odds and luck, tested alone in Rehearsal. 2. plays. 3. seasons, pledges
and the report. 4. rival tactics. 5. founders. 6. screens. **Next, in this order:** sound for the
core verb; "arrange for me" at National; more rule cards.

**Checks:** `season.test.ts` (rules), `invariants.test.ts` (a random player tries every play),
`playtest/verb.playtest.ts` (is the verb a skill?), `playtest/economy.playtest.ts` (dead resources).
