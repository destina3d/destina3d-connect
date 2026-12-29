# Destina 3D Connect

Open your game in a coding assistant and paste this prompt.

> Use https://github.com/destina3d/destina3d-connect to publish this game to Destina 3D. Follow AGENTS.md, prepare the covers and listing, and show me everything before submitting.

**Early access uses staging.** The repository is public. The preview still requires tester access. You need a playable HTTPS URL and an assistant that can run Node.js 22+ on the same computer as your browser. A chat session without local commands or access to your game cannot complete pairing from a link alone.

1. The assistant runs Connect and gives you a temporary link. Open it on that computer, enter the tester password privately if asked and sign in with GitHub. First sign-in creates your account. If the preview drops the link, reopen it after sign-in.
2. Enable submissions, complete your public profile if prompted and approve access. If the preview requires a separate profile, save it [here](https://staging.destina3d.com/studio?tab=profile) and reopen the link. The browser may ask to reach your local network.
3. Review the listing, game URL, artwork and rights with your assistant. Confirm the exact version to send for editorial review. [Studio history](https://staging.destina3d.com/studio?tab=history) tracks the decision. Staging submissions stay on staging. Your game stays on its own host.

## Assistant setup

Read [AGENTS.md](AGENTS.md) for the complete workflow. The bridge uses Node built-ins. No global install, database connection or MCP registration is needed. Optional local cover export uses Sharp.

For persistent MCP integration, register a user-level stdio server named destina3d with command node and the absolute path to destina3d-connect.mjs. Run login separately and refresh tools after approval. For an existing listing, ask to claim the exact slug and follow the resolve_game and submit_game_claim tool descriptions.

## Environments and maintenance

One client selects one origin. Use the same mode for every command. The default is staging. DESTINA3D_MODE=local selects localhost port 3000. Production is reserved for a separately configured OAuth client with DESTINA3D_MODE=production and DESTINA3D_TOKEN in a secure environment. Browser login is unavailable there. Never copy a test session into production. Change the default only after production authorization and submission support are tested.

Run node --test to check the bridge. To refresh the platform's pinned staging download from a reviewed checkout, run

```sh
sed 's/^const pinnedMode = null;$/const pinnedMode = "staging";/' destina3d-connect.mjs > ../destina3d/vendor/destina3d-connect.mjs
```

Disconnect in Studio to revoke access. The logout command removes the selected session from this computer. Keep ~/.destina3d-connect private.
