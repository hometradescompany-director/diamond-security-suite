# POS Systems in Diamond Security Suite

Diamond follows the shared POS Systems doctrine:

https://github.com/hometradescompany-director/Swarm-Home-Hub/blob/main/README.POS.md

Here, **POS** means **Piece of Shit System**: assume permissions drift, claims conflict, operators make mistakes, clocks disagree and an apparently healthy surface can conceal unsafe state.

## Diamond application

Diamond therefore prefers:

- explicit authority before action;
- claims and approvals as separate events;
- bounded, reviewable capability;
- append-only evidence for consequential security decisions;
- typed denial and failure states;
- no silent privilege inheritance;
- no security conclusion that cannot be traced back to evidence.

"Welcome to the Shit Show" is the reminder that security engineering begins where idealized control ends.

A secure system should not merely block bad actions. It should be able to explain who asked, who approved, what was allowed, what was denied, and why.
