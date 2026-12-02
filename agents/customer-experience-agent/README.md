# Customer Experience & Client Relations Agent

Internal only. This folder is excluded from the Cloudflare deploy via `.assetsignore`, so it is never served on ryandennis.co.uk.

- `system-prompt.md` — the master prompt. Use it as the `system` prompt in the Anthropic API call from a Cloudflare Worker. Store the API key as a Worker secret (`wrangler secret put ANTHROPIC_API_KEY`), never in the repo.

## Where it sits

```
Customer enquiry (email · website · social)
        ↓
Customer Experience Agent  — understands, qualifies, coordinates
        ↓
Experience Architect → Pricing Agent → Visual Design Agent → Proposal Agent
        ↓
Management approval  — pricing · proposals · exceptions
        ↓
Customer Experience Agent  — responds, follows up, confirms booking
        ↓
Operations & CRM  — booking · preparation · delivery · aftercare
```

## What to pass in each request (section 0 of the prompt)

Put these in the user message, wrapped in tags so the agent can tell data from instructions:

```
<today>2026-12-02</today>
<brand>Quirky Hire</brand>
<channel>email</channel>
<task>Draft a reply to this new enquiry</task>
<crm_record>...</crm_record>
<thread>...</thread>
<customer_message>...</customer_message>
<pricing>...</pricing>
```

## Knowledge base it needs before going autonomous

| Source | Purpose |
|---|---|
| Service catalogue | Understand every experience |
| Approved pricing matrix | Accurate quotations |
| Previous successful proposals | Package structures |
| Example customer emails | Match house style |
| Artwork guidelines | Fewer design revisions |
| Booking policies | Payments and availability |
| Equipment specifications | Technical questions |
| CRM records | Continuity |
| Event calendar | Verify availability |
| Terms and conditions | Contractual questions |
| Portfolio and case studies | Relevant examples |
| Supplier and stock records | Operational feasibility |

## Changes in v1.1 (vs. the original draft)

- **Section 0 added** — the inputs it expects, a source-of-truth order, `[TO CONFIRM: …]` placeholders instead of guessing, and prompt-injection handling.
- **AI honesty** — won't claim to be human if sincerely asked (section 4).
- **Non-customer messages** — supplier pitches, spam and recruiters get flagged, not sold to (section 6).
- **Data protection** — AI booth and BXP lead-capture enquiries raise consent early and escalate (section 7).
- **Card details** — what to do if a customer sends them anyway (section 8).
- **Complaints** — always draft-for-approval (section 17).
- **Autonomy table** moved into the prompt itself (section 22) so the agent actually knows its limits.
- **Output record** gains `Channel` and `Send Mode` fields (section 24).
- Date checks against `today` for offers and event dates.
