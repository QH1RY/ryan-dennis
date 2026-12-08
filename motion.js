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
  const journeyPin = journey.firstElementChild;
  const journeyWindow = journey.querySelector('.journey-window');
  const chapterTrack = journey.querySelector('.chapters');
  const nav = document.querySelector('.nav');
  const mobileNav = document.querySelector('.mobile-nav');
  const sections = [...document.querySelectorAll('main section[id]')];
  const links = [...nav.querySelectorAll('a')];
  const visuals = [...document.querySelectorAll('.brand-motion,.case-frame,.mindset,.project-photo,.work-preview-card,.chapters article')];
  const inPageLinks = links.map(link => {
    if (!link.hash || link.origin !== location.origin || link.pathname !== location.pathname || link.search !== location.search) return null;
    try { return { link, id: decodeURIComponent(link.hash.slice(1)) }; } catch { return null; }
  }).filter(Boolean);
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

    let activeSection;
    for (let index = sections.length - 1; index >= 0; index--) {
      if (sections[index].getBoundingClientRect().top > viewport * .4) continue;
      activeSection = sections[index];
      break;
    }
    for (const { link, id } of inPageLinks) {
      const currentId = activeSection?.id;
      const activeId = currentId === 'tripadvisor' || currentId === 'linkedin-project' ? 'work' : currentId;
      if (id === activeId) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }

    if (!motionAllowed()) return;

    const heroRect = hero.getBoundingClientRect();
    if (heroRect.bottom > 0 && heroRect.top < viewport) {
      const scrollProgress = clamp(-heroRect.top / Math.max(1, heroRect.height));
      stage.style.setProperty('--hero-scroll', String(scrollProgress));
      stage.style.setProperty('--hero-travel', (scrollProgress * Math.min(heroRect.height * .18, 104)) + 'px');
      if (heroRenderer) {
        try {
          if (heroRenderer.render(scrollProgress, pointerX, pointerY)) queueDraw();
        } catch {
          stage.removeAttribute('data-renderer');
          heroRenderer = undefined;
        }
      }
    }

    const pinStyle = getComputedStyle(journeyPin);
    const stickyTop = parseFloat(pinStyle.top);
    if (pinStyle.position === 'sticky' && Number.isFinite(stickyTop)) {
      const journeyRect = journey.getBoundingClientRect();
      const journeyStyle = getComputedStyle(journey);
      const topInset = parseFloat(journeyStyle.paddingTop) + parseFloat(journeyStyle.borderTopWidth);
      const bottomInset = parseFloat(journeyStyle.paddingBottom) + parseFloat(journeyStyle.borderBottomWidth);
      const availableWidth = Math.max(0, chapterTrack.scrollWidth - journeyWindow.clientWidth);
      const travel = journeyRect.height - topInset - bottomInset - journeyPin.offsetHeight;
      // Finish just before the pin releases so the final chapter is visible at rest.
      const position = clamp((stickyTop - journeyRect.top - topInset) / Math.max(1, travel * .94));
      chapterTrack.style.setProperty('--journey-offset', (-availableWidth * position) + 'px');
    } else {
      chapterTrack.style.removeProperty('--journey-offset');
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
      stage.style.removeProperty('--hero-scroll');
      stage.style.removeProperty('--hero-travel');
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
  if (preference.addEventListener) preference.addEventListener('change', updateMotion);
  else if (preference.addListener) preference.addListener(updateMotion);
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
    if (!link || !mobileNav.open || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    mobileNav.open = false;
    const destination = inPageLinks.find(item => item.link === link);
    const target = destination && document.getElementById(destination.id);
    if (target) {
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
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
