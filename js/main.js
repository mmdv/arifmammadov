const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

$('#year').textContent = new Date().getFullYear();

// Header dial: the needle follows the page, the label names the section
const sections = $$('[data-nav]');
const dialNeedle = $('#dial-needle');
const dialLabel = $('#dial-label');
const flood = $('.flood');
const sheet = $('.sheet');
const jobs = $$('.job');
let stage;
// No opening circle for reduced motion or phones held sideways
const simple = () => reduced || (innerHeight <= 500 && innerWidth > innerHeight * 1.1);

function onScroll() {
  const vh = innerHeight;
  const max = root.scrollHeight - vh;
  dialNeedle.style.transform = `rotate(${(scrollY / Math.max(1, max)) * 360}deg)`;

  root.classList.toggle('scrolled', scrollY > 40);
  let name = sections[0].dataset.nav;
  for (const s of sections) if (s.getBoundingClientRect().top <= (s === flood && !simple() ? -vh * 0.25 : vh * 0.5)) name = s.dataset.nav;
  if (dialLabel.textContent !== name) dialLabel.textContent = name;

  jobs.forEach((j) => {
    const r = j.getBoundingClientRect();
    j.classList.toggle('active', r.top < vh * 0.62 && r.bottom >= vh * 0.62);
  });

  // The last circle: yellow opens up until it is the page
  if (!simple()) {
    const top = flood.getBoundingClientRect().top;
    const p = clamp((vh * 0.3 - top) / (vh * 0.8));
    const r = p * p * Math.hypot(innerWidth, vh);
    sheet.style.clipPath = p >= 1 ? 'none' : `circle(${r}px at 70% 45%)`;
    // Words appear once the yellow is behind all of them
    sheet.style.setProperty('--text-in', clamp((p - 0.74) / 0.16));
    root.classList.toggle('no-fade', p > 0 && Math.max(0, top) + vh * 0.45 - r < 110);
    root.classList.toggle('on-yellow', r > Math.hypot(innerWidth * 0.7, vh * 0.45));
    stage?.cover(p >= 1);
  } else {
    sheet.style.clipPath = '';
    sheet.style.setProperty('--text-in', 1);
    const over = flood.getBoundingClientRect().top < 40;
    root.classList.toggle('no-fade', over);
    root.classList.toggle('on-yellow', over);
    stage?.cover(false);
  }
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

// Menu: a dial whose needle swings to the section you are about to pick
const menu = $('#menu');
const menuNeedle = $('#menu-needle');
const links = $$('.menu-list a');
const point = (i) => { menuNeedle.style.transform = `rotate(${links[i].dataset.angle}deg)`; };
$('#menu-open').addEventListener('click', () => {
  menu.showModal();
  const now = links.findIndex((a) => a.textContent.trim() === dialLabel.textContent);
  links.forEach((a, i) => (i === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  point(Math.max(0, now));
});
$('#menu-close').addEventListener('click', () => menu.close());
links.forEach((a, i) => {
  a.addEventListener('pointerenter', () => point(i));
  a.addEventListener('focus', () => point(i));
});

// In-page links
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const target = $(a.getAttribute('href'));
  if (!target) return;
  e.preventDefault();
  if (menu.open) menu.close();
  // Push first, so Back returns to where the reader was
  history.pushState(null, '', target.id === 'top' ? location.pathname : `#${target.id}`);
  go(target);
}));

function go(target) {
  const top = target.id === 'top' ? 0 : target.getBoundingClientRect().top + scrollY;
  // Glide to near sections, jump to far ones
  const far = Math.abs(top - scrollY) > innerHeight * 2;
  scrollTo({ top, behavior: reduced || far ? 'instant' : 'smooth' });
  (target.id === 'contact' ? sheet : target).focus({ preventScroll: true });
}

// Tabbing into the contact sheet opens it
sheet.addEventListener('focusin', (e) => {
  if (e.target !== sheet && !root.classList.contains('on-yellow')) scrollTo({ top: $('#contact').getBoundingClientRect().top + scrollY, behavior: 'instant' });
});

// Projects: swipe or scroll sideways, the arrows move one card
const strip = $('#projects');
const prev = $('#prev');
const next = $('#next');
if (strip) {
  const step = () => strip.children[1].offsetLeft - strip.children[0].offsetLeft;
  const slide = (dir) => strip.scrollBy({ left: dir * step(), behavior: reduced ? 'instant' : 'smooth' });
  const ends = () => {
    const room = strip.scrollWidth - strip.clientWidth;
    prev.disabled = strip.scrollLeft < 4;
    next.disabled = strip.scrollLeft > room - 4;
    $('.arrows').classList.toggle('none', room < 4);
  };
  prev.addEventListener('click', () => slide(-1));
  next.addEventListener('click', () => slide(1));
  strip.addEventListener('scroll', ends, { passive: true });
  new ResizeObserver(ends).observe(strip);
}

const copy = $('#copy');
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('.mail').textContent);
    copy.textContent = 'Copied';
  } catch {
    getSelection().selectAllChildren($('.mail'));
    copy.textContent = 'Selected';
  }
  setTimeout(() => { copy.textContent = 'Copy email'; }, 2000);
});

// 3D is an enhancement: the page is complete without it
const start = async () => {
  if (reduced) { root.classList.add('no-scene'); return; }
  try {
    const { createScene } = await import('./scene.js?v=d1260e97');
    stage = createScene($('#stage'));
    root.classList.add('has-scene');
    onScroll();
  } catch (err) {
    root.classList.add('no-scene');
    console.warn('3D scene unavailable, showing the drawn logo instead.', err);
  }
};
if (document.readyState === 'complete') start();
else addEventListener('load', start);
