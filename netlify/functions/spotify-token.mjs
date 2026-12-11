// spotify-token.mjs: the live-site version of the /spotify-token address in
// vite.config.js. Netlify runs this on its server, never in the browser, so
// your Spotify secret stays private.
//
// The keys come from Netlify's settings (Site configuration > Environment
// variables), NOT from .env.local, which never leaves your computer.

let cached = null; // { token, expiresAt }, reused while this server stays awake

export default async () => {
  const id = process.env.SPOTIFY_CLIENT_ID;
  const secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) {
    return Response.json(
      { error: 'Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Netlify > Environment variables, then redeploy.' },
      { status: 500 }
    );
  }
  try {
    if (!cached || Date.now() > cached.expiresAt) {
      const response = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'),
        },
        body: 'grant_type=client_credentials',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error_description || data.error || 'Spotify refused the keys');
      // Refresh a minute early so we never hand out an expired token.
      cached = { token: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 };
    }
    return Response.json({ token: cached.token });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
};

// The address this function answers at, same as on your computer.
export const config = { path: '/spotify-token' };
