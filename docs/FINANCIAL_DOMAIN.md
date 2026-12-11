# Financial Domain Baseline

This is the initial domain baseline. The detailed calculation specification must be completed in Phase 0 before implementation.

## Core concepts
- **User:** an individual identity and private financial workspace.
- **Household:** an optional collaboration boundary that may contain multiple users.
- **Financial account:** a user's or household's representation of an asset or liability; not necessarily a connected bank account.
- **Transaction:** dated movement or adjustment assigned to an account and optionally a category.
- **Income/expense:** cash-flow classification; transfers between owned accounts must not be double-counted as income or expense.
- **Budget:** target spending/income for a period and categories.
- **Debt:** liability with balance, APR/rate type, minimum payment, due date, fees, and payment history as applicable.
- **Savings goal:** target amount, current funding, target date, and contribution plan.
- **Scenario:** a set of assumptions used to model a possible future outcome.
- **Life plan:** a milestone-oriented scenario such as buying a home or preparing for a child.

## Money and precision rules
- Currency must be explicit on every financial record or inherited through a rigorously defined account context.
- Store fixed currency amounts in integer minor units where practical (for example USD cents).
- Use a decimal arithmetic implementation for calculations involving rates, fractions, compounding, and amortization.
- Do not use JavaScript `Number` floating-point arithmetic as the authoritative money engine.
- Make rounding rules explicit and consistent. Explain when rounding occurs.
- Never combine currencies without an explicit exchange-rate source, timestamp, and conversion rule. Multi-currency is not an MVP assumption.

## Calculation behavior
- Keep calculations in pure, deterministic domain functions with typed inputs and outputs.
- The UI formats values; it does not independently reimplement financial formulas.
- Every result includes the assumptions and date range that produced it.
- Changes to an input must recalculate from source data, not from previously rounded display values.
- Handle zero/negative balances, overpayments, missed payments, irregular income, leap years, month-end dates, rate changes, and insufficient cash-flow cases deliberately.
- Distinguish APR, APY, nominal rate, effective rate, fees, escrow, taxes, insurance, and recurring maintenance costs.

## Debt payoff engines
Support and clearly distinguish:
- Minimum-only baseline.
- Snowball: smallest balance first, with a documented tie-break rule.
- Avalanche: highest applicable interest rate first, with a documented tie-break rule.
- User-defined custom order.

A payoff output should show monthly payment allocation, projected payoff date, total interest under stated assumptions, and comparison against the baseline. Never imply that a projection accounts for future rate changes or new charges unless modeled.

## Planning modules
### Home purchase
Inputs may include target purchase price, down payment, closing costs, loan assumptions, property tax, homeowner insurance, mortgage insurance, HOA, maintenance, moving costs, current savings, emergency reserves, and desired date. Outputs should distinguish cash needed at closing from ongoing housing cost and post-purchase reserves.

### Family / child planning
Allow user-defined scenarios for one-time and recurring costs, childcare, leave, income changes, insurance, healthcare assumptions, education savings, and timing. Avoid presenting generic estimates as universally applicable; show editable inputs and sources for any benchmark assumptions.

## AI boundary
AI may explain outputs produced by the calculation engine, summarize user-authorized trends, and help users understand available options. AI must not be the source of authoritative numeric results, silently create assumptions, initiate transactions, or claim professional advisory status.
