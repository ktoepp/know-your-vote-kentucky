# AI summary evaluation set

`bills-20.json` names 20 bills from the 2026 Regular Session for checking summary changes by hand. It holds identifiers only, never bill text or summaries.

It has 4 fixed anchors (SB 197, HB 904, HB 500, HB 1), 8 bills that changed after introduction and 8 that did not. Half of each group of 8 was enacted. Within each group the bills are the first 4 by `md5(bill_number)`. Kentucky data has no `Comm Sub` text type, so "changed" comes from the bill history.
