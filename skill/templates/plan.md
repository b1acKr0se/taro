<!-- The plan of every ticket, trivial included, written with `taro ticket edit <ID> --plan`.
Keep the seven sections, in this order, with these headings; a high plan adds Parts and Risks after Out of scope.
A trivial or low plan asks no approval and may be written after the build: the Accept card shows it.
Goal and Size are one line each.
The bullet sections have no count limit: every bullet earns its place.
Merge near-duplicate bullets into one.
The approval card shows Goal, Choices I made, the mockups and Size; View plan shows the rest. -->
## Goal
<the user outcome, one line>

## Choices I made
- <a choice the user did not make> — <one-line why>
<high: `- <decision> — default: <what I chose> — <why>`>
<every decision the user must check: an interpretation, a design, a fix approach, a scope boundary they did not state>
<never something they already decided, or a detail they need not judge>

## What you'll see
- <a user-visible change>
<one bullet per change the user will see or do differently, so nothing visible is missing>
<in their terms (screens, wording, behaviour), never internal mechanisms>

## Mockups
- <mockup-what-device.png> — <what changes on that screen>
<leave this section out unless the plan adds or changes visible UI, a new element or state on an existing screen included>
<one line per side-by-side image of the changed component: before and after, or the options>
<save each in `$TARO_EVIDENCE/<ID>/`, and describe what is new or different in the user's terms>
<the plugin does not show the approval card while a listed image is missing>

## Out of scope
- <what this does not do>
<what the user might expect from the request but this ticket leaves alone>
<leave out nothing they could assume is included>

## Parts
- <child id> — <what it does> — <S|M|L> — depends on: <ids or none>
<high only: one line per child, in build order>
<over L is two children>
<`depends on: none` runs children in parallel, the default: depend only on a child whose interface you use or whose part of a file you change>
<a file two children change is marked `(shared: <part>)` in both Owns>
<the plugin holds the card until each child exists with Owns, Interfaces and Tests>

## Risks
- <what could go wrong> — <how the plan meets it>
<high only>

## How I'll prove it
- <an outcome criterion and its evidence: a screenshot (phone, desktop) or a test>
<one bullet per outcome criterion (levels/medium.md), with how it will be shown>
<the screenshots for the EVIDENCE `ux:` pass, and the tests: every changed behaviour has one>

## Size
<complexity, review level, rough time, on one line: "Medium: one independent review; about 1 hour.">
