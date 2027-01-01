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

  const url = `${location.origin}/api/mcp`;
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setMsg('Copied.'), () => setMsg('Could not copy. Select the text and copy it.'));

  return (
    <div className="settings">
      <h2>Connect an AI agent</h2>
      <p>Plan meals and add recipes by chatting with an AI agent. It needs to support remote MCP servers, which some apps call custom connectors.</p>
      <ol className="steps">
        <li>In your agent, open its settings and add a connector or MCP server. Some apps only allow this on their website or desktop app, or on certain plans.</li>
        <li>Name it “Simmer &amp; Fig” and use this address:
          <input readOnly aria-label="Server address" value={url} onFocus={(e) => e.target.select()} />
          <button type="button" onClick={() => copy(url)}>Copy address</button>
        </li>
        <li>If asked how to sign in, choose OAuth. A page opens here: sign in and press Allow.</li>
        <li>In a new chat, turn the connector on if your app needs that, then ask for something.</li>
      </ol>
      <p>Things to ask:</p>
      <ul>
        <li>“Plan dinners for next week in Simmer &amp; Fig.”</li>
        <li>“What can I cook with chickpeas?”</li>
        <li>“Add the recipe in this photo.”</li>
        <li>“We made the soup tonight, log it.”</li>
      </ul>
      <p>Your agent can read recipes, save draft weeks, log cooks and add recipes. It cannot approve a week, or change or delete recipes. Drafts show up under Week for you to approve. A connection lasts 90 days; after that, connect again.</p>
      <details>
        <summary>My agent asks for an API key or token</summary>
        <div className="settings">
          <p>Create a token and paste it as the API key or Bearer token. In a settings file, send it as the header <code>Authorization: Bearer &lt;token&gt;</code></p>
          <button type="button" className="primary" onClick={create}>Create token</button>
          {token && <>
            <input readOnly aria-label="Token" value={token} onFocus={(e) => e.target.select()} />
            <button type="button" onClick={() => copy(token)}>Copy token</button>
            <small>Shown only once, and works for 90 days. Treat it like a password.</small>
          </>}
        </div>
      </details>
      <button type="button" onClick={() => revokeTokens().then(() => { setToken(''); setMsg('All apps disconnected.'); }, (e: Error) => setMsg(e.message))}>Disconnect all apps and tokens</button>
      {msg && <p className="msg">{msg}</p>}
    </div>
  );
}
