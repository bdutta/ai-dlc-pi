# Gate Guard Gap Record

AI-DLC pre-tool guards are enforced at the host `tool_call` seam. A guard that cannot hard-block on a
harness is omitted and recorded here — never registered advisory-only.

| Guard | Host seam | Pi | PiG | Native Pi |
|-------|-----------|----|-----|-----------|
| state-transition | `tool_call` blocking verdict | hard-block | hard-block (isolated Node subprocess) | manual verification required |
| plan-approval | `tool_call` blocking verdict | hard-block | hard-block (isolated Node subprocess) | manual verification required |
| reviewer-scope | `tool_call` blocking verdict | hard-block | hard-block (isolated Node subprocess) | manual verification required |
| review-freeze | `tool_call` blocking verdict | hard-block | hard-block (isolated Node subprocess) | manual verification required |

## Documented gaps

- **native-pi manual verification** (state-transition, plan-approval, reviewer-scope, review-freeze): this
  development environment's `pi` executable is a symlink to `pig`; native `pi` in-process `tool_call`
  refusal is validated only on a host with a distinct `pi` binary. The adapter registers the same
  consolidated `tool_call` handler on the Pi-compatible surface and blocks in-process fake-host tests.
