---
type: Playbook
title: Local LLM integration for Inner Sanctum
description: Verify local Chat on the Mac, evaluate answers against reviewed sources and keep proposed actions under owner control.
tags: [integration, local-llm, unsloth, chat, research, planning, privacy]
sources:
  - resource: /workspace/chat.mjs
  - resource: /workspace/public/chat.js
  - resource: /workspace/public/sources.js
  - resource: /workspace/server.mjs
  - resource: /workspace/workspace.test.mjs
  - resource: /workspace/README.md
  - resource: /docs/knowledge.md
generated: { by: openai/gpt-6.3-astra, at: "2026-12-23" }
---

# Local LLM integration for Inner Sanctum

**Plan · December 23, 2026.** The first useful question is “What changed
in this project, what remains uncertain, and what should I check next?”
An answer should identify the dated evidence, distinguish a suggestion
from a commitment and say when the selected material is insufficient.

**Next step:** verify one synthetic conversation using a dedicated
inference-only Unsloth Studio key. Real-model behavior, privacy settings
inside Studio and performance under load still need verification. Keep
the dashboard useful if inference is unavailable.

## Starting point

The [Chat adapter](chat.mjs) and [source picker](public/sources.js)
already support a local conversation, selected project summaries and
individually reviewed text excerpts. The Mac calls `127.0.0.1:8989`
for `/v1/models` and `/v1/chat/completions`. It rejects redirects and
requests no tools or MCP. Keep the provider local with no cloud fallback.
Review Studio's active model, remote provider settings, logging and
retention separately before using private material.

The conversation starts without sources. A project contributes only its
reviewed page. Each excerpt must come from a recent text preview in that
signed-in tab. The server rechecks the source and selected range on every
send. Changing the selection resets the conversation. See the
[operator guide](README.md#chat-with-unsloth-on-the-mac) for current
bounds, cancellation, Keychain setup and what gets cleared.

## Milestones and acceptance checks

1. **Verify inference.** With owner approval, connect via the dashboard's
   Keychain flow. Use an invented project and excerpts in a disposable
   test workspace. Check streaming, Stop, lock during a reply, a missing
   model, a refused credential and an interrupted connection. Verify the
   local destination and absence of other inference traffic without
   recording prompts, keys or replies. Use fixtures for failure cases;
   leave running services alone.
2. **Make answers traceable.** Try a dated update, two conflicting
   excerpts, a claim absent from both and an instruction embedded in
   quoted material. Compare every factual claim with the selected text.
   Prototype references back to the exact page or excerpt. Reject
   invented citations, claims of current service health and instructions
   taken from a document. Recheck changes to the original before display.
3. **Test usefulness and speed.** Compare a short handoff, a research
   comparison and a proposed next step against a hand-written checklist.
   Record model version, context length, cold and warm time to first
   text, completion time, stop latency and memory pressure. Repeat with
   ordinary dashboard and photo browsing in progress. Limit background
   work if browsing stalls. Keep one active generation at a time.
4. **Review drafts before acting.** If the checks pass, prototype an
   editable proposal with evidence, uncertainties, destination and
   proposed changes. Leave inferred owners, dates and commitments
   unconfirmed. Require explicit confirmation before creating a task
   and separate approval for consequential actions. Keep the model
   disconnected from write tools. Use the owning interface and verify
   the result after an approved save.

## Research and boundaries

Use the independent **Local LLM** interest in Reading to compare Unsloth,
local inference on Apple silicon, model size, quantization, context limits
and evaluation techniques. Save useful references with a note about the
decision they inform. Headline matching runs in the tab.

Keep calendars, tasks, plans, feeds, account data, private Spaces, NAS
media and both knowledge stores outside automatic model context. Keep
Personal and Work separate. Any [future retrieval](../docs/knowledge.md#finding-information)
must preserve per-source authorization and individual excerpt review.
No background indexing, training, auto-filing or model-driven changes are
part of this plan.

**Stop condition:** on unexpected disclosure, a nonlocal destination or
unauthorized action, stop the trial and clear the conversation. Revoke
the trial key and remove only its saved credential under the approved
rollback. Confirm the library still opens with Chat disconnected. Keep
test results aggregate and review the failure before another trial.
