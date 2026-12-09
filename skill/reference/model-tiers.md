# Model tiers

The manager when it picks an owner's model, and a task owner when it picks a subagent's.

## Gates

- A model the user named wins.
- Choose only from the models the project allows. Never assume Sonnet or Haiku exist.

## Tiers

Paseo gives no tier for a model: `paseo provider models <provider> --json` lists only a name and a
one-line description. Judge the tier with this table; tiers compare across providers, and a version
keeps its family's tier.

| Tier | Use it for | Examples |
| --- | --- | --- |
| top | hard or risky work: new styles, mockups, risky code | Opus, Fable, GPT Astra |
| middle | everyday work: routine building and review | Sonnet, GPT Sol, GPT terra, Gemini Pro, Grok |
| cheapest | quick, mechanical work | Haiku, GPT luna, Gemini Flash |

If a model is not in the table: go by the provider's description ("fast and affordable", "frontier",
"everyday"). If that still does not place it: treat it as not cheaper than anything.

## Stepping down to a cheaper model

1. Take the allowed list. For a manager's pick: the owner's model. For an owner's pick: the allowed
   subagent models.
   If the allowed subagent models are empty: the owner's own model is the list.
2. Keep only the cheaper models: a lower tier than the model you step down from. The same tier is not cheaper.
3. Pick one of the same provider.
   If there is none: take the nearest cheaper one of any allowed provider. An Opus owner with only GPT
   terra allowed below it uses terra for easy work.
4. If no allowed model is cheaper: keep the model you have.
