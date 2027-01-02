// The door to the two Student Plus pages, 3D teeth and the Anatomy Lab. The server holds their content and sends
// it only to a paid-up account, so this file decides what to show, never who may see it.
// Uses supabaseClient, currentUser, esc and $ from app.js.
window.Plus = (() => {
  const PAGES = {
    teeth: { name: '3D teeth', lab: () => window.Teeth, about: 'Turn a tooth in 3D, cut it open and name its cusps, roots and tissues.' },
    anatomy: { name: 'The Anatomy Lab', lab: () => window.Anatomy, about: 'Learn the bones, foramina, muscles, arteries and veins of the head and neck on real anatomical plates, then name them from memory.' },
  };
  const HOUR = 36e5;
  let shown = '', turn = 0, at = {}, state = {}; // at: when each page's content was last sent. state: 'loading', 'locked' or an error

  async function get(path) {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) throw new Error('Please sign in again.');
    const res = await fetch('/api/lab/' + path, { headers: { Authorization: `Bearer ${data.session.access_token}` } }).catch(() => { throw new Error('Could not reach DentalOS. Check your connection and try again.') });
    if (res.ok) return res;
    const reply = await res.json().catch(() => null), error = new Error(reply?.error || 'The server could not answer. Please try again.');
    error.code = reply?.code;
    throw error;
  }

  function draw(page) {
    const p = PAGES[page], s = state[page], open = window.DENTALOS_CONFIG?.billing === true;
    $(page + 'body').hidden = !at[page];
    $(page + 'gate').innerHTML = at[page] ? '' : s === 'locked'
      ? `<div class="plancard"><h2>${p.name} ${page === 'teeth' ? 'are' : 'is'} part of Student Plus</h2><p>${p.about}</p><p>${open ? 'A$5 a month or A$45 a year, with the AI study tools included.' : 'Payments are not set up yet, so it cannot be bought at the moment.'}</p><button class="primary" data-act="go-plan">See Student Plus</button></div>`
      : !s || s === 'loading' ? '<div role="status" aria-label="Loading"><div class="skel"></div><div class="skel"></div><div class="skel short"></div></div>'
      : `<div class="err" role="alert">${esc(s)}<br><button class="outline" data-plus="retry">Try again</button></div>`;
  }
  function lock(page) { delete at[page]; state[page] = 'locked'; PAGES[page].lab().stop(); draw(page); }

  async function check(page) {
    const mine = turn;
    if (!at[page] && state[page] !== 'locked') { state[page] = 'loading'; draw(page); }
    try {
      const content = await (await get(page)).json();
      if (mine !== turn) return;
      const first = !at[page];
      at[page] = Date.now(); draw(page);
      if (first) PAGES[page].lab().start(content);
    } catch (e) {
      if (mine !== turn) return;
      if (e.code === 'premium_required') lock(page);
      else if (!at[page]) { state[page] = e.message; draw(page); } // content already here stays usable through a lost connection
    }
  }

  document.addEventListener('click', e => { if (e.target.closest('[data-plus=retry]') && shown) check(shown); });
  // Coming back after paying in another tab.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && currentUser && shown && state[shown] === 'locked') check(shown); });

  return {
    onPage(p) {
      shown = PAGES[p] ? p : '';
      if (shown && currentUser && !(Date.now() - at[p] < HOUR)) check(p);
    },
    /** Called when someone signs in or out, so one person's access never carries over to another. */
    onSession() {
      turn++; at = {}; state = {};
      for (const page in PAGES) { PAGES[page].lab().stop(); draw(page); }
      if (shown && currentUser) check(shown);
    },
    /** One Anatomy Lab picture. */
    async plate(name) {
      const mine = turn;
      try { return await (await get('plates/' + name)).blob(); } catch (e) { if (mine === turn && e.code === 'premium_required') lock('anatomy'); throw e; }
    },
  };
})();
