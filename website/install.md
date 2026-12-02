# Install the framenv skill

These instructions are for coding agents (Claude Code, Codex and others). Follow them to install the framenv skill into the user's project, so that you know how to build and preview UI prototypes with framenv.

framenv serves HTML prototype screens from a `framenv/` folder with Tailwind, components and live reload, and shows them in device frames. The skill tells you where screens go, what is already provided and how to start the server.

## Requirements

Node.js 20 or newer, so that `npx` is available. Bun works too (`bunx framenv`).

## Install into the current project

Run this from the project root:

```sh
npx -y framenv skill
```

It writes the skill to both locations agents read from:

```
.claude/skills/framenv/SKILL.md   # Claude Code
.agents/skills/framenv/SKILL.md   # Codex and other agents
```

Running it again updates the skill to the latest version. It does not touch anything else in the project.

## Install for every project

If the user wants the skill available everywhere, install it into their home folder instead:

```sh
npx -y framenv skill --global
```

This writes `~/.claude/skills/framenv/SKILL.md` and `~/.agents/skills/framenv/SKILL.md`.

## Start a prototype as well

If the user also wants a starter prototype, run this instead. It creates a `framenv/` folder with a sample screen and theme, and installs the skill:

```sh
npx -y framenv init
```

Then start the server with `npx framenv` and open the printed URL. Leave it running in the background, since it is a long-running process.

## Manual install

If you cannot run `npx`, download the skill file directly and save it to the same paths:

```sh
mkdir -p .claude/skills/framenv .agents/skills/framenv
curl -fsSL https://raw.githubusercontent.com/ssebastianoo/framenv/main/skill/SKILL.md -o .claude/skills/framenv/SKILL.md
cp .claude/skills/framenv/SKILL.md .agents/skills/framenv/SKILL.md
```

## After installing

1. Tell the user which files you wrote.
2. Read `SKILL.md` and follow it when the user asks you to prototype, mock up or explore the design of screens, flows or components.
3. Some agents load skills only at startup. If yours does, tell the user to restart the session so the skill is picked up.

More: https://github.com/ssebastianoo/framenv
