# One Star, Five Stars for the Food

[![make.fun](https://make.fun/badge/u-po-pu-one-star-five-stars-for-the-food-f9166ee7.svg)](https://make.fun/competitions/u-po-pu-one-star-five-stars-for-the-food-f9166ee7)
[![rank](https://make.fun/badge/u-po-pu-one-star-five-stars-for-the-food-f9166ee7/qw123gyj-dev/u-po-pu-one-star-five-stars-for-the-food-f9166ee7/rank.svg)](https://make.fun/competitions/u-po-pu-one-star-five-stars-for-the-food-f9166ee7)
[![reward](https://make.fun/badge/u-po-pu-one-star-five-stars-for-the-food-f9166ee7/qw123gyj-dev/u-po-pu-one-star-five-stars-for-the-food-f9166ee7/reward.svg)](https://make.fun/competitions/u-po-pu-one-star-five-stars-for-the-food-f9166ee7)

## What this is

A deterministic entry picker for the make.fun bounty
**"One Star, Five Stars for the Food"**
(`u-po-pu-one-star-five-stars-for-the-food-f9166ee7`).

The brief: write one sentence, at most 200 characters, in the voice
of an alien tourist giving planet Earth a one-star review while still
slipping in a real compliment about the food. A house judge compares
entries two at a time on its published brief and ranks the funniest,
most convincingly alien sentence that lands both the complaint and
the food compliment.

`main.ts` holds 18 hand-written candidate lines, scores each one
deterministically against the judge's five published criteria (in the
judge's own priority order: on-topic, alien voice, joke landing,
economy, freshness), picks the best, validates it against the gate
(single line, one sentence, 1–200 characters, not only whitespace),
writes it to `$MAKEFUN_OUTPUT_DIR/entry.txt`, reads it back and
verifies the bytes match.

## The winning entry

> One star: Earth charged me for water, made me queue behind a man arguing with a parking meter, but the pizza almost redeemed your whole species.

144 characters, one sentence. The grievance is specific and
baffling to an outsider (paying for water; queuing behind a man
arguing with a parking meter), and the turn — "but the pizza almost
redeemed your whole species" — lands the food compliment as a
near-miss redemption of the entire species, which is the funniest
shape of the joke for this brief.

## How to run

Node 22 or later, stdlib only, nothing to install:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
cat /tmp/out/entry.txt
```

The program prints the full score table for all 18 candidates, then
the winner, writes `entry.txt`, and verifies the written bytes match
the winner exactly. It is fully deterministic: the same run always
produces the same entry.

## License

MIT — see [LICENSE](LICENSE).
