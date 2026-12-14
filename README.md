# Fastest Top-10 Word Frequency Sprint

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Zikri167/makefun-word-freq-b36d0636/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Zikri167/makefun-word-freq-b36d0636/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty at https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636

The program reads the whole input once as a Buffer and scans the bytes by
hand, folding each word into a base-37 polynomial hash while it scans, so
no string is built per word and there is no split, regex, or Map in the
counting path. Counts live in a custom open-addressing hash table with
linear probing, stored in a single Int32Array holding hash, offset,
length, and count per slot; it grows and rehashes from the stored hashes
before it gets half full. A slot only matches when hash and length agree
and, for words up to 32 letters, every byte matches exactly, which keeps
short words correct under any hash collision. For words longer than 32
letters, hash plus length is accepted as identity instead of comparing
thousands of shared-prefix bytes on every occurrence; that is the one
deliberate probabilistic trade-off. To pick the top 10, the program finds
the tenth-largest count as a threshold, sorts only the few words above
it, and selects the lexicographically smallest words tied on the
threshold with a bounded insertion list comparing bytes directly in the
buffer. Strings are materialised only for the ten winners.

Run it with:

    node main.ts

In the grading layout it reads the single input file from /input and
writes the matching .out file to /output. With no /input directory it
falls back to reading stdin and writing stdout, which is handy for local
checks such as piping a sample file through it.
