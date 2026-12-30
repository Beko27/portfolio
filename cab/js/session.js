import { TURNSTILE_SITE_KEY } from './config.js';

// Live only: writing needs a signed-in phone (Supabase anonymous sign-in behind a Turnstile bot check).
const BOT_HELP = 'The bot check did not load. Turn off your ad blocker, or open this page in Chrome or Safari. Then try again.';
let tsLoad;
function turnstileToken(box) {
  if (!TURNSTILE_SITE_KEY) return null;
  tsLoad ??= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.onload = res;
    s.onerror = () => { tsLoad = null; rej(new Error(BOT_HELP)); };
    document.head.append(s);
  });
  return tsLoad.then(() => new Promise((res, rej) => {
    document.querySelector(box).replaceChildren();
    window.turnstile.render(box, { sitekey: TURNSTILE_SITE_KEY, callback: res, 'error-callback': () => rej(new Error(BOT_HELP)) });
  }));
}

// Returns this phone's account id, or null in the demo.
export async function signIn(backend, box = '#ts') {
  if (!backend.auth) return null;
  const { data } = await backend.auth.getSession();
  if (data.session) return data.session.user.id;
  const captchaToken = await turnstileToken(box);
  const { data: d, error } = await backend.auth.signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined);
  if (error) throw new Error('Couldn\'t check this phone. Try again');
  return d.user.id;
}
