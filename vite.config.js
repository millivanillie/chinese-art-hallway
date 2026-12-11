// vite.config.js: settings for the Vite development server.
//
// PROXY: the museum doesn't send the CORS "permission note" that browsers
// require, so the browser blocks our requests. Instead, the page asks OUR
// OWN server (localhost) for e.g. /cma-api/..., and Vite fetches the real
// museum address and passes the answer back. Vite isn't a browser, so CORS
// doesn't apply to it, and to the browser everything comes from localhost.
//
// Each rule: requests starting with the key get forwarded to `target`,
// with the key removed from the front of the path (`rewrite`).
import { defineConfig, loadEnv } from 'vite';

function forward(prefix, target) {
  return {
    target,
    changeOrigin: true, // tell the museum's server the request is for its own address
    rewrite: (path) => path.replace(prefix, ''),
  };
}

// SPOTIFY TOKEN: Spotify wants your client ID + secret before it answers.
// The secret must stay private, so the browser never sees it. Instead the
// page asks our server for /spotify-token; the server reads the keys from
// .env.local, trades them with Spotify for a temporary access token
// (good for 1 hour), and hands back only that token.
// (On the live site, netlify/functions/spotify-token.mjs does the same job.)
function spotifyToken(env) {
  let cached = null; // { token, expiresAt }, reused until it's nearly expired

  return {
    name: 'spotify-token',
    configureServer(server) {
      server.middlewares.use('/spotify-token', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        const id = env.SPOTIFY_CLIENT_ID;
        const secret = env.SPOTIFY_CLIENT_SECRET;
        if (!id || !secret) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to .env.local, then restart npm run dev.' }));
          return;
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
          res.end(JSON.stringify({ token: cached.token }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // loadEnv reads .env.local. The '' means "load every variable", not just
  // ones starting with VITE_ (those would be sent to the browser, which we don't want).
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [spotifyToken(env)],
    server: {
      proxy: {
        '/cma-api': forward('/cma-api', 'https://openaccess-api.clevelandart.org'),
        '/cma-images': forward('/cma-images', 'https://openaccess-cdn.clevelandart.org'),
        // The Met (Metropolitan Museum), used for the Republic and People's Republic rooms:
        '/met-api': forward('/met-api', 'https://collectionapi.metmuseum.org'),
        '/met-images': forward('/met-images', 'https://images.metmuseum.org'),
      },
    },
  };
});
