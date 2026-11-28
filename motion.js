(() => {
  'use strict';

  const root = document.documentElement;
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = document.querySelector('.motion-toggle');
  const progress = document.querySelector('.progress');
  const hero = document.querySelector('.hero');
  const stage = document.querySelector('.hero-stage');
  const canvas = stage.querySelector('canvas');
  const journey = document.querySelector('.journey');
  const journeyWindow = journey.querySelector('.journey-window');
  const chapterTrack = journey.querySelector('.chapters');
  const nav = document.querySelector('.nav');
  const mobileNav = document.querySelector('.mobile-nav');
  const sections = [...document.querySelectorAll('main section[id]')];
  const links = [...nav.querySelectorAll('a')];
  const visuals = [...document.querySelectorAll('.brand-motion,.case-frame,.mindset,.project-photo')];
  let paused = false;
  let framePending = false;
  let heroRenderer;
  let pointerX = 0;
  let pointerY = 0;

  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const motionAllowed = () => !paused && !preference.matches;

  function draw() {
    framePending = false;
    const viewport = innerHeight;
    const distance = root.scrollHeight - viewport;
    progress.style.transform = 'scaleX(' + (distance > 0 ? clamp(scrollY / distance) : 0) + ')';

    const activeSection = sections.findLast(section => section.getBoundingClientRect().top <= viewport * .4);
    for (const link of links) {
      const currentId = activeSection?.id;
      const activeId = currentId === 'tripadvisor' || currentId === 'linkedin-project' ? 'work' : currentId;
      if (link.hash === '#' + activeId) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }

    if (!motionAllowed()) return;

    const heroRect = hero.getBoundingClientRect();
    if (heroRenderer && heroRect.bottom > 0 && heroRect.top < viewport) {
      try {
        if (heroRenderer.render(clamp(-heroRect.top / heroRect.height), pointerX, pointerY)) queueDraw();
      } catch {
        stage.removeAttribute('data-renderer');
        heroRenderer = undefined;
      }
    }

    const journeyRect = journey.getBoundingClientRect();
    const stickyTop = parseFloat(getComputedStyle(journey.firstElementChild).top);
    const availableWidth = Math.max(0, chapterTrack.scrollWidth - journeyWindow.clientWidth);
    if (Number.isFinite(stickyTop) && availableWidth > 0) {
      const travel = Math.max(1, journeyRect.height - journey.firstElementChild.offsetHeight - stickyTop);
      chapterTrack.style.setProperty('--journey-offset', -availableWidth * clamp((stickyTop - journeyRect.top) / travel) + 'px');
    }

    for (const visual of visuals) {
      const rect = visual.getBoundingClientRect();
      const position = (rect.top + rect.height * .5) / viewport;
      visual.style.setProperty('--move', clamp((.58 - position) * 2.1, -1, 1));
    }
  }

  function queueDraw() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(draw);
  }

  function updateMotion() {
    const enabled = motionAllowed();
    const changing = root.classList.contains('motion-enabled') !== enabled;
    const anchor = changing && scrollY > 0
      ? document.elementFromPoint(innerWidth * .5, innerHeight * .44)?.closest('section')
      : null;
    const previousTop = anchor?.getBoundingClientRect().top;
    root.classList.toggle('motion-enabled', enabled);
    toggle.hidden = preference.matches;
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.textContent = paused ? 'Resume motion' : 'Pause motion';
    if (!enabled) {
      chapterTrack.style.removeProperty('--journey-offset');
      for (const visual of visuals) {
        visual.style.removeProperty('--move');
      }
      stage.removeAttribute('data-renderer');
    } else {
      if (!heroRenderer) loadHero();
    }
    if (anchor && Number.isFinite(previousTop)) {
      const shift = anchor.getBoundingClientRect().top - previousTop;
      if (shift) scrollBy(0, shift);
    }
    queueDraw();
  }

  let heroRequested = false;
  async function loadHero() {
    if (heroRequested) return;
    heroRequested = true;
    try {
      const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
      if (!context) return;
      const { createHero } = await import('./hero-scene.js');
      if (!motionAllowed()) {
        heroRequested = false;
        return;
      }
      heroRenderer = createHero(canvas, context, queueDraw, available => {
        if (available && motionAllowed()) stage.dataset.renderer = 'webgl';
        else stage.removeAttribute('data-renderer');
      });
      queueDraw();
    } catch {
      stage.removeAttribute('data-renderer');
    }
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    updateMotion();
  });
  preference.addEventListener('change', updateMotion);
  addEventListener('scroll', queueDraw, { passive: true });
  addEventListener('resize', queueDraw);
  hero.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || !motionAllowed()) return;
    const bounds = hero.getBoundingClientRect();
    pointerX = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    pointerY = (event.clientY - bounds.top) / bounds.height * 2 - 1;
    queueDraw();
  }, { passive: true });
  hero.addEventListener('pointerleave', () => {
    pointerX = 0;
    pointerY = 0;
    queueDraw();
  });

  nav.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || !mobileNav.open) return;
    mobileNav.open = false;
    const target = document.querySelector(link.hash);
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  });
  document.querySelector('.site-header').addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !mobileNav.open) return;
    mobileNav.open = false;
    mobileNav.querySelector('summary').focus();
  });

  const experiment = document.querySelector('.experiment');
  const experimentBody = experiment.querySelector('.experiment-body');
  const experimentTitle = experiment.querySelector('#experiment-title');
  const experimentCopy = experiment.querySelector('#experiment-copy');
  const choices = experiment.querySelector('.experiment-actions');
  const next = experiment.querySelector('.experiment-next');
  const reset = experiment.querySelector('.experiment-reset');
  const steps = [...experiment.querySelectorAll('[data-step]')];
  let selection = '';
  const scenes = ['attract', 'engage', 'remember'];

  function updateExperiment(step, title, message) {
    experimentBody.dataset.scene = scenes[step];
    experimentTitle.textContent = title;
    experimentCopy.textContent = message;
    choices.hidden = step !== 0;
    next.hidden = step !== 1;
    reset.hidden = step !== 2;
    steps.forEach((item, index) => {
      if (index === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    experimentTitle.focus({ preventScroll: true });
  }

  choices.addEventListener('click', event => {
    const choice = event.target.closest('[data-choice]');
    if (!choice) return;
    selection = choice.dataset.choice;
    updateExperiment(1, selection, 'You made a choice with a single action. An easy first step lets people participate while their curiosity is fresh.');
  });
  next.addEventListener('click', () => {
    updateExperiment(2, selection + '.', 'This is the takeaway you chose. Giving visitors a part in creating their experience gives them a detail they can tell someone about.');
  });
  reset.addEventListener('click', () => {
    updateExperiment(0, 'Curiosity opens the door.', 'What should someone take away from an experience?');
  });
  experiment.hidden = false;
  updateMotion();
})();
