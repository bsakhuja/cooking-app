import { useState } from 'react';

/** Creates the secret an AI agent uses to reach this household. It is shown once; only its hash is stored. */
export function Connect({ addToken, revokeTokens }: { addToken: (hash: string) => Promise<void>; revokeTokens: () => Promise<void> }) {
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState('');

  async function create() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    const next = `cook_${hex(bytes)}`;
    const hash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(next))));
    try {
      await addToken(hash);
      setToken(next);
      setMsg('');
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <div className="settings">
      <h2>Connect an AI agent</h2>
      <p>Any agent that supports MCP can then read your recipes, save draft weeks, log cooks and add new recipes, for example from a photo you share. It cannot approve a week, or change or delete recipes.</p>
      <ol>
        <li>Create a token and copy it.</li>
        <li>In your agent, add a remote MCP server (some apps call it a custom connector) with the URL <code>{location.origin}/api/mcp</code></li>
        <li>For sign-in choose API key or Bearer token and paste the token. Apps that only offer OAuth sign-in can’t connect yet.</li>
      </ol>
      <button type="button" className="primary" onClick={create}>Create token</button>
      {token && <>
        <input readOnly value={token} onFocus={(e) => e.target.select()} />
        <button type="button" onClick={() => navigator.clipboard.writeText(token).then(() => setMsg('Copied.'))}>Copy</button>
        <small>Shown only once. Treat it like a password.</small>
      </>}
      <button type="button" onClick={() => revokeTokens().then(() => { setToken(''); setMsg('All tokens revoked.'); }, (e: Error) => setMsg(e.message))}>Revoke all tokens</button>
      {msg && <p className="msg">{msg}</p>}
    </div>
  );
}
