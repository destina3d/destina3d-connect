# Destina 3D Connect

This standalone Node 22+ connector carries MCP messages between an assistant and Destina 3D. It has no dependencies and does not scan your files. Your coding assistant checks the current game folder with your permission.

1. Keep destina3d-connect.mjs outside all game repositories. Register it in your assistant's **user** MCP settings as a stdio server named destina3d. Set the command to node and pass the absolute path to the file as the only argument.
2. For local testing, sign in at http://localhost:3000/studio?tab=connections. Run `node destina3d-connect.mjs login`, open the printed link and approve on this computer. Keep the process running until approved. The link lasts three minutes.
3. Start or reconnect the assistant and ask it to claim the exact Destina 3D game slug from the game folder, for example `sunskip-local-test`. The assistant calls `resolve_game` with the slug and uses the returned slug, game ID and base version for submission. Confirm the public name, role and matches before submission.

Local access expires in ten minutes. Run login again to renew. Disconnect in Studio to revoke access and use `node destina3d-connect.mjs logout` to remove the local session under ~/.destina3d-connect. Keep that file private. Do not paste credentials in chat.

For a configured hosted pilot, supply DESTINA3D_MCP_URL (the trusted HTTPS /mcp endpoint) and DESTINA3D_TOKEN through the client’s secure environment. Hosted OAuth token acquisition and renewal are external to this pilot. Never supply these values from a game project.

Run `node --test` to check the bridge. No registry release or hosted service is included.
