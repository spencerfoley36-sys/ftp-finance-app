# @ftp/finance

The single authoritative money engine. Pure TypeScript, no I/O, no floats for money.
Spec: [docs/FINANCIAL_CALCULATION_SPEC.md](../../docs/FINANCIAL_CALCULATION_SPEC.md).

| Module | What it does |
|---|---|
| `money.ts` | `Money { cents: bigint, currency }`, string → cents parser, add/subtract/sum, formatting, largest-remainder `allocate` |
| `rounding.ts` | Local `decimal.js` instance (precision 34), rate parsing from strings, HALF_UP and CEILING rounding to cents |
| `amortization.ts` | Level payment and month-by-month schedule for one fixed-rate loan, with failure states and a 600-month cap |
| `debt.ts` | Multi-debt payoff: minimum-only, snowball, avalanche, custom; cascade, tie-breaks, failure states, warnings, baseline comparison |

Fixtures live in `fixtures/*.json` with provenance. A fixture marked `"verifiedBy": "pending-external"` has been checked by hand and by a second implementation but **not yet** in a spreadsheet by a second person.

```powershell
npm test
```
