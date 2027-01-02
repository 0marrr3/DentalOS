// The Plan page. It only ever shows what the server says: opening a checkout, or coming back from
// one, unlocks nothing. Uses supabaseClient, currentUser, esc, notify and $ from app.js.
window.Billing = (() => {
  const on = () => window.DENTALOS_CONFIG?.billing === true;
  // The only address the billing functions sell from (supabase/functions/_shared/http.ts). Previews link to it.
  const LIVE = 'https://dentalos-06i0.netlify.app', preview = location.origin !== LIVE;
  const PLANS = [['monthly', 'Monthly', 'A$5', 'a month'], ['annual', 'Annual', 'A$45', 'a year']];
  let status = null, error = '', busy = '', confirming = false, turn = 0;

  const day = s => s ? new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  // Square's dates have no time, so read them as local days.
  const date = s => day(s && s + 'T12:00:00');
  // The server stores the moment after the last paid day.
  const lastDay = s => s ? day(new Date(new Date(s).getTime() - 864e5)) : '';

  const TEXT = {
    none: () => ['Free plan', 'You are on the free plan. Your logbook, notes, resources and flashcard review are included.'],
    checkout_open: () => ['Payment not confirmed yet', 'You started a checkout and Square has not confirmed a payment. If you have paid, check again in a moment.'],
    confirming: () => ['Payment received', 'Square is setting up your subscription. There is no need to pay again.'],
    review: () => ['Your payment needs a check', 'Square took a payment that does not match the plan price, so we are not starting the plan automatically. Please contact support and do not pay again.'],
    active: s => ['Student Plus is active', s.period_end ? `Renews after ${lastDay(s.period_end)}.` : ''],
    ending: s => ['Student Plus is ending', `Your plan is cancelled and will not renew. You keep access until ${date(s.cancel_at)}.`],
    past_due: () => ['Your renewal was not paid', 'Student Plus is locked until the renewal goes through. Square emails you a link to pay the invoice.'],
    failed: () => ['Payment did not go through', 'You have not been charged. You can try again below.'],
    paused: () => ['Student Plus is paused', 'Your subscription is paused, so its features are locked.'],
    canceled: () => ['Student Plus has ended', 'Everything you saved is still here. You can subscribe again below.'],
    deactivated: () => ['Student Plus has stopped', 'Square could not keep billing this subscription. You can subscribe again below.'],
    refunded: () => ['Payment refunded', 'Your last payment was refunded, so Student Plus is locked.'],
    disputed: () => ['Payment in dispute', 'The bank is reviewing your last payment. Student Plus is locked until that is settled.'],
  };
  const CAN_CHECK = ['checkout_open', 'confirming', 'past_due', 'failed'];

  function render() {
    const body = $('planbody');
    if (!on()) {
      body.innerHTML = window.Study?.hasPlus()
        ? '<div class="plancard"><h2>Student Plus is active</h2><p>The AI study tools, 3D teeth and the Anatomy Lab are unlocked on your account.</p></div>'
        : `<div class="plancard"><h2>Student Plus is not open yet</h2><p>Payments are not set up on DentalOS, so there is nothing to buy and nothing will be charged. Everything on the free plan works as normal.</p></div>
          <div class="planprices">${PLANS.map(([, name, price, per]) => `<article class="plancard"><h2>${name}</h2><p class="planprice"><strong>${price}</strong> ${per}</p><p>Planned price</p></article>`).join('')}</div>`;
      return;
    }
    const note = error ? `<div class="planerror" role="alert">${esc(error)}</div>` : '';
    if (!status) {
      body.innerHTML = note + (error ? '<button class="outline" data-plan="reload">Try again</button>' : '<div class="plancard"><p>Loading your plan…</p></div>');
      return;
    }
    if (preview) {
      const has = status.premium;
      body.innerHTML = `${note}<div class="plancard"><h2>${has ? 'Student Plus is active' : 'Free plan'}</h2><p>${has ? 'The AI study tools, 3D teeth and the Anatomy Lab are unlocked on your account. Manage or cancel your plan on the live site.' : TEXT.none()[1]}</p>${has ? `<div class="planactions"><a class="outline" href="${LIVE}/#plan">Manage on the live site</a></div>` : ''}</div>
        ${has ? '' : `<div class="planprices">${PLANS.map(([, name, price, per]) => `<article class="plancard"><h2>${name}</h2><p class="planprice"><strong>${price}</strong> ${per}</p><a class="primary" href="${LIVE}/#plan">Subscribe on the live site</a></article>`).join('')}</div>`}
        <p class="planmeta">This is a preview of DentalOS. Plans are bought and managed on the live site.</p>`;
      return;
    }
    const s = status, [title, text] = (TEXT[s.state] || TEXT.none)(s);
    const off = busy ? ' disabled' : '';
    const buttons = [
      CAN_CHECK.includes(s.state) ? `<button class="outline" data-plan="refresh"${off}>${busy === 'refresh' ? 'Checking…' : 'Check again'}</button>` : '',
      s.can_cancel && !confirming ? `<button class="ghost" data-plan="ask-cancel"${off}>Cancel subscription</button>` : '',
    ].join('');
    body.innerHTML = `${note}
      <div class="plancard"><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}${s.plan && s.state !== 'none' ? `<p class="planmeta">${s.plan === 'annual' ? 'Annual plan, A$45 a year' : 'Monthly plan, A$5 a month'}</p>` : ''}
      ${confirming ? `<div class="planconfirm"><b>Cancel Student Plus?</b><p>${s.premium && s.period_end ? `You keep access until ${lastDay(s.period_end)} and will not be charged again.` : 'You will not be charged for another period.'}</p><div class="planactions"><button class="outline" data-plan="keep"${off}>Keep my plan</button><button class="primary" data-plan="cancel"${off}>${busy === 'cancel' ? 'Cancelling…' : 'Cancel subscription'}</button></div></div>` : ''}
      ${buttons ? `<div class="planactions">${buttons}</div>` : ''}</div>
      ${s.can_checkout ? `<div class="planprices">${PLANS.map(([id, name, price, per]) => `<article class="plancard"><h2>${name}</h2><p class="planprice"><strong>${price}</strong> ${per}</p><button class="primary" data-plan="checkout" data-id="${id}"${off}>${busy === id ? 'Opening Square…' : `Choose ${name.toLowerCase()}`}</button></article>`).join('')}</div><p class="planmeta">Prices are in Australian dollars. Plans renew automatically until you cancel, which you can do here at any time. You pay on Square’s secure page.</p>` : ''}
      ${!s.can_checkout && s.state === 'none' ? '<p class="planmeta">New Student Plus subscriptions are closed at the moment. Nothing has been charged.</p>' : ''}`;
  }

  async function call(name, body) {
    const { data, error: e } = await supabaseClient.functions.invoke(name, { body });
    if (!e) return data;
    const reply = await e.context?.json?.().catch(() => null);
    throw new Error(reply?.error || 'Could not reach DentalOS. Check your connection and try again.');
  }

  async function load(refresh = false) {
    if (!on() || !supabaseClient || !currentUser) return render();
    const mine = ++turn;
    render();
    try {
      const next = await call('billing-status', { refresh });
      if (mine !== turn) return;
      status = next; error = next.refreshed ? '' : 'Square could not be reached just now, so this may be out of date.';
      if (refresh) window.Study?.recheck(); // the AI tools may have just unlocked
    } catch (e) {
      if (mine !== turn) return;
      error = e.message;
    }
    render();
  }

  /** Square's own hosted page, or nothing. */
  function checkoutPage(url) {
    return typeof url === 'string' && /^https:\/\/square\.link\/u\/[\w-]+$/.test(url) ? url : '';
  }

  async function act(action, id) {
    if (busy) return;
    error = '';
    if (action === 'ask-cancel' || action === 'keep') { confirming = action === 'ask-cancel'; return render(); }
    if (action === 'reload') return load();
    busy = action === 'checkout' ? id : action;
    render();
    try {
      if (action === 'refresh') await load(true);
      if (action === 'checkout') {
        const url = checkoutPage((await call('square-create-checkout', { plan: id })).checkout_url);
        if (!url) throw new Error('Square did not return a checkout page for this site, so nothing was opened.');
        location.assign(url);
        return;
      }
      if (action === 'cancel') { await call('square-cancel-subscription', {}); confirming = false; notify('Subscription cancelled'); await load(); }
    } catch (e) {
      const message = e.message;
      if (action === 'checkout') await load(); // it may have refused because a payment is already in progress
      error = message;
    } finally { if (action !== 'checkout' || error) busy = ''; render(); }
  }

  document.addEventListener('click', e => { const b = e.target.closest('[data-plan]'); if (b) act(b.dataset.plan, b.dataset.id); });
  // Coming back from Square with the Back button can restore the page with its buttons still disabled.
  addEventListener('pageshow', e => { if (e.persisted && on()) { busy = ''; load(true); } });

  return {
    /** Called whenever the page is opened. */
    show: () => load(),
    /** Called when someone signs in or out, so one person never sees another's plan. */
    reset() { turn++; status = null; error = ''; busy = ''; confirming = false; if ($('page-plan').classList.contains('active')) load(); else render(); },
    /** Redraws without asking the server again. */
    draw: () => render(),
  };
})();
