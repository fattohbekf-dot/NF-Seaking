(function () {
  const SEASONS = {
    winter: {
      id: 'winter',
      uzName: 'Qish',
      icon: '❄️',
      badge: 'Qishgi mavsum (Avto)',
      tip: 'Qishki sokinlik — chuqur fokus va IELTS Band 8+ uchun ideal vaqt!',
      particleColor: 'rgba(224, 242, 254, 0.8)',
      particleType: 'snow'
    },
    spring: {
      id: 'spring',
      uzName: 'Bahor',
      icon: '🌸',
      badge: 'Bahorgi mavsum (Avto)',
      tip: 'Bahorgi yangilanish — yangi so\'zlar va Speaking ravonligini oshiring!',
      particleColor: 'rgba(249, 168, 212, 0.78)',
      particleType: 'petal'
    },
    summer: {
      id: 'summer',
      uzName: 'Yoz',
      icon: '☀️',
      badge: 'Yozgi mavsum (Avto)',
      tip: 'Yozgi energiya — har kuni 1 ta Full Mock Test bilan tez o\'sish!',
      particleColor: 'rgba(253, 224, 71, 0.72)',
      particleType: 'spark'
    },
    autumn: {
      id: 'autumn',
      uzName: 'Kuz',
      icon: '🍁',
      badge: 'Kuzgi mavsum (Avto)',
      tip: 'Kuzgi barqarorlik — Writing va Reading strategiyalarini pishiting!',
      particleColor: 'rgba(251, 146, 60, 0.8)',
      particleType: 'leaf'
    }
  };

  function detectRealSeason(date = new Date()) {
    const m = date.getMonth() + 1; // 1..12
    if (m === 12 || m <= 2) return 'winter';
    if (m >= 3 && m <= 5) return 'spring';
    if (m >= 6 && m <= 8) return 'summer';
    return 'autumn';
  }

  let particles = [];
  let animFrame = null;
  let currentSeasonId = 'winter';

  function initParticles(canvas) {
    const count = window.innerWidth < 700 ? 24 : 44;
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 2 + Math.random() * 4.2,
      vx: -0.4 + Math.random() * 0.8,
      vy: 0.4 + Math.random() * 1.1,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.03
    }));
  }

  function startCanvasLoop() {
    const canvas = document.getElementById('season-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      initParticles(canvas);
    }
    window.addEventListener('resize', resize);
    resize();

    if (animFrame) cancelAnimationFrame(animFrame);

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cfg = SEASONS[currentSeasonId] || SEASONS.winter;
      ctx.fillStyle = cfg.particleColor;

      for (const p of particles) {
        p.x += p.vx + Math.sin(p.angle) * 0.35;
        p.y += cfg.particleType === 'spark' ? -p.vy * 0.65 : p.vy;
        p.angle += p.spin;

        if (p.y > canvas.height + 12) { p.y = -12; p.x = Math.random() * canvas.width; }
        if (p.y < -12) { p.y = canvas.height + 12; p.x = Math.random() * canvas.width; }
        if (p.x > canvas.width + 12) p.x = -12;
        if (p.x < -12) p.x = canvas.width + 12;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        if (cfg.particleType === 'snow' || cfg.particleType === 'spark') {
          ctx.beginPath();
          ctx.arc(0, 0, p.r * 0.72, 0, Math.PI * 2);
          ctx.fill();
        } else if (cfg.particleType === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * 1.2, p.r * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // leaf diamond
          ctx.beginPath();
          ctx.moveTo(0, -p.r * 1.2);
          ctx.lineTo(p.r * 0.9, 0);
          ctx.lineTo(0, p.r * 1.2);
          ctx.lineTo(-p.r * 0.9, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      animFrame = requestAnimationFrame(draw);
    }
    draw();
  }

  function applySeason(mode = 'auto') {
    const resolved = mode === 'auto' ? detectRealSeason() : (SEASONS[mode] ? mode : detectRealSeason());
    currentSeasonId = resolved;
    document.documentElement.setAttribute('data-season', resolved);
    const meta = SEASONS[resolved];
    const pill = document.getElementById('season-pill-label');
    if (pill) {
      pill.textContent = `${meta.icon} ${meta.uzName}${mode === 'auto' ? ' (Avto)' : ''}`;
    }
    const tipEl = document.getElementById('season-hero-tip');
    if (tipEl) {
      tipEl.textContent = `${meta.icon} ${meta.uzName} mavsumi: ${meta.tip}`;
    }
    return meta;
  }

  window.NFSeason = {
    SEASONS,
    detectRealSeason,
    applySeason,
    startCanvasLoop
  };
})();
