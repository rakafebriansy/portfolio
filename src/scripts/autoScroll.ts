export class AutoScrollController {
  private el: HTMLElement;
  private speed: number;
  private dir: number;
  private exact = 0;
  private loopWidth = 0;
  private paused = false;
  private visible = false;
  private lastTime: number | null = null;
  
  private timer?: number;
  private rAF?: number;
  private ac = new AbortController();

  constructor(el: HTMLElement) {
    this.el = el;
    const d = el.dataset;
    
    this.speed = Number(d.speed) || 30;
    this.dir = d.direction === 'reverse' ? -1 : 1;

    this.autoClone();
    
    this.init(d.pauseHover !== 'false', d.pauseTouch !== 'false');
  }

  private init(hover: boolean, touch: boolean): void {
    const s = this.el.style;
    s.scrollBehavior = 'auto';
    s.willChange = 'scroll-position';
    
    this.update();

    const { signal } = this.ac;
    if (hover) {
      this.el.addEventListener('mouseenter', () => this.pause(), { signal });
      this.el.addEventListener('mouseleave', () => this.resume(), { signal });
    }
    if (touch) {
      this.el.addEventListener('touchstart', () => this.pause(), { signal, passive: true });
      this.el.addEventListener('touchend', () => {
        this.clearTimer();
        this.timer = window.setTimeout(() => this.resume(), 1500);
      }, { signal });
    }

    this.loop();
  }

  public update(): void {
    const originalCount = Number(this.el.dataset.cloned) || 0;
    const totalKids = this.el.children.length;

    if (originalCount > 0 && totalKids > originalCount) {
      const first = this.el.children[0] as HTMLElement;
      const nextSetFirst = this.el.children[originalCount] as HTMLElement;
      this.loopWidth = nextSetFirst.offsetLeft - first.offsetLeft;
    } else {
      this.loopWidth = 0;
    }

    if (this.loopWidth <= 0) {
      this.pause();
    } else {
      if (this.dir === -1 && this.el.scrollLeft <= 1) {
        this.exact = this.loopWidth;
        this.el.scrollLeft = this.loopWidth;
      }
      if (this.paused && !this.lastTime) this.resume();
    }
  }

  public setVisible(v: boolean): void {
    this.visible = v;
    this.el.dataset.visible = v ? "true" : "false";
    if (v) this.update();
  }

  private autoClone(): void {
    if (this.el.dataset.cloned) return;
    
    const children = Array.from(this.el.children);
    const originalCount = children.length;
    if (originalCount === 0) return;

    const targetWidth = Math.max(this.el.clientWidth * 2, this.el.scrollWidth * 2);
    
    while (this.el.scrollWidth < targetWidth && this.el.children.length < 60) {
      for (const c of children) {
        const clone = c.cloneNode(true) as HTMLElement;
        clone.setAttribute('aria-hidden', 'true');
        this.el.appendChild(clone);
      }
    }
    this.el.dataset.cloned = String(originalCount);
  }

  private pause(): void {
    this.paused = true;
    this.lastTime = null;
  }

  private resume(): void {
    if (this.loopWidth <= 0) return;
    this.paused = false;
    this.exact = this.el.scrollLeft;
    this.lastTime = null;
    this.update();
  }

  private loop(): void {
    const step = (now: number): void => {
      if (!this.paused && this.visible && this.loopWidth > 0) {
        if (!this.lastTime) this.lastTime = now;
        const dt = (now - this.lastTime) / 1000;
        this.lastTime = now;

        this.exact += this.speed * this.dir * dt;

        if (this.dir === 1 && this.exact >= this.loopWidth) {
          this.exact -= this.loopWidth; // Kurangi tepat 1 periode
        } else if (this.dir === -1 && this.exact <= 0) {
          this.exact += this.loopWidth; // Tambah tepat 1 periode
        }

        this.el.scrollLeft = this.exact;
      } else {
        this.lastTime = null;
      }
      this.rAF = window.requestAnimationFrame(step);
    };
    
    this.rAF = window.requestAnimationFrame(step);
  }

  private clearTimer(): void {
    if (this.timer !== undefined) window.clearTimeout(this.timer);
  }

  public destroy(): void {
    if (this.rAF !== undefined) window.cancelAnimationFrame(this.rAF);
    this.clearTimer();
    this.ac.abort();
  }
}

const instances = new Map<Element, AutoScrollController>();
let io: IntersectionObserver | null = null;
let ro: ResizeObserver | null = null;

export function initUniversalAutoScroll(): void {
  cleanup();

  const els = document.querySelectorAll<HTMLElement>('[data-auto-scroll]');
  if (!els.length) return;

  io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      instances.get(e.target)?.setVisible(e.isIntersecting);
    }
  }, { threshold: 0.1 });

  ro = new ResizeObserver((entries) => {
    for (const e of entries) {
      instances.get(e.target)?.update();
    }
  });

  for (const el of els) {
    const ctrl = new AutoScrollController(el);
    instances.set(el, ctrl);
    io.observe(el);
    ro.observe(el);
  }
}

export function cleanup(): void {
  for (const ctrl of instances.values()) {
    ctrl.destroy();
  }
  instances.clear();
  io?.disconnect();
  ro?.disconnect();
  io = ro = null;
}

document.addEventListener('DOMContentLoaded', initUniversalAutoScroll);
document.addEventListener('astro:page-load', initUniversalAutoScroll);
document.addEventListener('astro:before-swap', cleanup);