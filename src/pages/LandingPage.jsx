// LandingPage.jsx — ArcS public marketing landing page.
// v2: Weather-reactive hero background + ArcS brand redesign.
//
// Weather: Open-Meteo API (free, no key). Browser geolocation → weather code
// → one of 9 CSS-animated background states. Falls back to clear-sky on deny.
//
// Brand: "Arc" in Orbitron (geometric), "S" in DM Sans amber — Sunserk mark.
// Tagline: "From Complexity to Clarity"
//
// Preserved from v1: LoginModal, ToolDetailPanel, contact form, all API calls.
// All Arc references replaced with ArcS.

import { useState, useEffect, useRef } from 'react'
import { useNavigate }                  from 'react-router-dom'
import { useAuth }                      from '../context/AuthContext'
import { forgotPassword, sendContactEnquiry } from '../services/api'

// ── Tool data ────────────────────────────────────────────────────
const TOOLS = [
  {
    code:     'quotex',
    name:     'QuoteX',
    emoji:    '📋',
    status:   'live',
    oneLiner: 'End-to-end quotation lifecycle management',
    bullets:  [
      '65% faster RFQ cycle time',
      'Automate and standardize bids',
      '3x faster access to critical insights',
      'Multi-currency, real-time FX rates',
    ],
    description: 'Professional quotation management for manufacturing and trading. Generate, track, revise and follow up on customer quotations from a single platform.',
    features: [
      { icon: '📄', title: 'Smart Quote Generation',  detail: 'Create branded, professional PDF quotations in seconds. Your logo, colours, and layout — every time.' },
      { icon: '🔢', title: 'Structured Numbering',    detail: 'Auto-generated quote numbers with tenant code, user initials, and year. No duplicates, ever.' },
      { icon: '🔄', title: 'Version Control',          detail: 'Revise quotes without losing history. V1, V2, V3 — all linked. Customers always get the right version.' },
      { icon: '📊', title: 'Live Tracker',             detail: 'See every active quote, its status, and next action in one view.' },
      { icon: '🔔', title: 'Automated Follow-ups',    detail: 'Configurable reminder emails sent when follow-up dates pass. Per-tenant frequency settings.' },
      { icon: '📈', title: 'Win/Loss Analytics',      detail: 'Dashboard showing quote status breakdown, monthly trends, and Pareto analysis of loss reasons.' },
    ],
  },
  {
    code:     'negoassist',
    name:     'NegoAssist',
    emoji:    '🤝',
    status:   'coming_soon',
    oneLiner: 'AI-assisted supplier negotiation',
    bullets:  [
      'Structured negotiation playbooks',
      '25% better outcomes with AI guidance',
      'Prepare 2x faster',
    ],
    description: 'AI-assisted supplier negotiation. Analyse supplier quotes, benchmark pricing, and close better deals faster.',
    features: [
      { icon: '🤖', title: 'AI Price Benchmarking',   detail: 'Compare supplier quotes against market benchmarks and historical data automatically.' },
      { icon: '📝', title: 'Negotiation Playbooks',   detail: 'Structured frameworks tailored to your category and supplier relationship.' },
      { icon: '📉', title: 'Savings Tracking',        detail: 'Track negotiated savings versus targets across suppliers and categories.' },
      { icon: '🤝', title: 'Supplier Scorecards',     detail: 'Maintain performance history across quality, price, and delivery for every supplier.' },
    ],
  },
  {
    code:     'bidiq',
    name:     'BidIQ',
    emoji:    '⚙️',
    status:   'coming_soon',
    oneLiner: 'AI-powered RFQ to decision engine',
    bullets:  [
      'From RFQ to decision 2x faster',
      '30% better decisions with AI insights',
      'Full transparency — decisions powered by data',
    ],
    description: 'Smart RFQ generation and AI-assisted comparison reports. Convert BOMs to supplier RFQ packages in minutes.',
    features: [
      { icon: '📦', title: 'BOM to RFQ in Minutes',  detail: 'Upload a Bill of Materials and RFQGen builds a complete RFQ package automatically.' },
      { icon: '📊', title: 'Comparison Reports',      detail: 'AI-generated side-by-side comparison of supplier responses.' },
      { icon: '📧', title: 'Bulk Supplier Dispatch',  detail: 'Send RFQs to multiple suppliers simultaneously with one click.' },
      { icon: '🗂',  title: 'Document Management',   detail: 'All RFQ documents, responses, and comparisons organised by project.' },
    ],
  },
]

// ── Weather state definitions ────────────────────────────────────
// Each state defines the CSS background and whether to use dark or light text overlay.
// isDark = true  → white text, darker glass panel (for dark/stormy backgrounds)
// isDark = false → dark text, lighter glass panel (for bright/sunny backgrounds)
const WEATHER_STATES = {
  sunny: {
    label: 'Clear',
    isDark: false,
    bg: `
      linear-gradient(180deg,
        #87CEEB 0%, #b0e0ff 30%, #c8ecff 55%,
        #d4f1ff 70%, #e8f8ff 85%, #f0faff 100%
      )`,
    extra: 'sun',
  },
  partly_cloudy: {
    label: 'Partly Cloudy',
    isDark: false,
    bg: `linear-gradient(180deg, #6fa8c7 0%, #9ec5de 35%, #c2dced 65%, #d8edf7 100%)`,
    extra: 'clouds_light',
  },
  overcast: {
    label: 'Overcast',
    isDark: true,
    bg: `linear-gradient(180deg, #4a5568 0%, #5f6b7c 30%, #718096 60%, #8a9ab0 100%)`,
    extra: 'clouds_heavy',
  },
  drizzle: {
    label: 'Drizzle',
    isDark: true,
    bg: `linear-gradient(180deg, #3d4f5f 0%, #4a5f72 30%, #5a7080 60%, #6b8090 100%)`,
    extra: 'rain_light',
  },
  rain: {
    label: 'Rain',
    isDark: true,
    bg: `linear-gradient(180deg, #2d3748 0%, #374151 30%, #424d5a 60%, #4d5a68 100%)`,
    extra: 'rain_heavy',
  },
  thunderstorm: {
    label: 'Thunderstorm',
    isDark: true,
    bg: `linear-gradient(180deg, #1a202c 0%, #2d3748 40%, #374151 100%)`,
    extra: 'storm',
  },
  snow: {
    label: 'Snow',
    isDark: false,
    bg: `linear-gradient(180deg, #b0c4d8 0%, #c8d8e8 35%, #dce8f0 65%, #eef5fa 100%)`,
    extra: 'snow',
  },
  fog: {
    label: 'Foggy',
    isDark: false,
    bg: `linear-gradient(180deg, #8fa8b8 0%, #a8becf 35%, #c0d2de 65%, #d4e2ea 100%)`,
    extra: 'fog',
  },
  night: {
    label: 'Clear Night',
    isDark: true,
    bg: `linear-gradient(180deg, #0a0e1a 0%, #0d1528 35%, #111e35 65%, #16253f 100%)`,
    extra: 'stars',
  },
  night_rain: {
    label: 'Night Rain',
    isDark: true,
    bg: `linear-gradient(180deg, #0c1220 0%, #141a2a 35%, #1a2235 65%, #202a40 100%)`,
    extra: 'rain_night',
  },
  default: {
    label: 'Clear',
    isDark: false,
    bg: `linear-gradient(180deg, #87CEEB 0%, #b0e0ff 40%, #d4f1ff 75%, #f0faff 100%)`,
    extra: 'sun',
  },
}

// Map Open-Meteo WMO weather codes → our state keys
function codeToState(code, isNight) {
  if (isNight) {
    if ([51,53,55,61,63,65,80,81,82].includes(code)) return 'night_rain'
    return 'night'
  }
  if (code === 0)                          return 'sunny'
  if ([1,2].includes(code))               return 'partly_cloudy'
  if (code === 3)                          return 'overcast'
  if ([45,48].includes(code))             return 'fog'
  if ([51,53,55].includes(code))          return 'drizzle'
  if ([61,63,65,80,81,82].includes(code)) return 'rain'
  if ([71,73,75,77,85,86].includes(code)) return 'snow'
  if ([95,96,99].includes(code))          return 'thunderstorm'
  return 'sunny'
}

// ── Global CSS ───────────────────────────────────────────────────
const GLOBAL_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@700;900&family=Space+Grotesk:wght@300;400;500;600;700&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  html { scroll-behavior: smooth; }
  body { font-family: 'Space Grotesk', sans-serif; color: #1a2332; overflow-x: hidden; }

  ::-webkit-scrollbar { width: 5px; }
  ::-webkit-scrollbar-track { background: #0a1020; }
  ::-webkit-scrollbar-thumb { background: #2e75b6; border-radius: 3px; }

  /* ── Weather canvas ── */
  .arc-hero-canvas {
    position: absolute; inset: 0; overflow: hidden; pointer-events: none;
  }

  /* ── Sun ── */
  .arc-sun {
    position: absolute; top: 12%; right: 18%;
    width: 90px; height: 90px; border-radius: 50%;
    background: radial-gradient(circle, #FFE87C 0%, #FFD700 40%, #FFA500 100%);
    box-shadow: 0 0 60px 20px rgba(255,215,0,0.35), 0 0 120px 40px rgba(255,165,0,0.15);
    animation: arc-sun-pulse 6s ease-in-out infinite;
  }
  @keyframes arc-sun-pulse {
    0%,100% { box-shadow: 0 0 60px 20px rgba(255,215,0,0.35), 0 0 120px 40px rgba(255,165,0,0.15); }
    50%      { box-shadow: 0 0 80px 30px rgba(255,215,0,0.45), 0 0 160px 60px rgba(255,165,0,0.2); }
  }

  /* ── Light clouds ── */
  .arc-cloud {
    position: absolute;
    background: rgba(255,255,255,0.82);
    border-radius: 50px;
    animation: arc-cloud-drift linear infinite;
  }
  @keyframes arc-cloud-drift {
    from { transform: translateX(-120px); }
    to   { transform: translateX(110vw);  }
  }

  /* ── Rain drops ── */
  .arc-rain-drop {
    position: absolute; top: -20px;
    width: 1.5px; border-radius: 2px;
    background: linear-gradient(180deg, transparent 0%, rgba(160,196,220,0.8) 100%);
    animation: arc-rain-fall linear infinite;
  }
  @keyframes arc-rain-fall {
    from { transform: translateY(-20px) skewX(-10deg); }
    to   { transform: translateY(110vh)  skewX(-10deg); }
  }

  /* ── Stars ── */
  .arc-star {
    position: absolute; border-radius: 50%;
    background: white;
    animation: arc-star-twinkle ease-in-out infinite alternate;
  }
  @keyframes arc-star-twinkle {
    from { opacity: 0.2; transform: scale(0.8); }
    to   { opacity: 1;   transform: scale(1.2); }
  }

  /* ── Snow flakes ── */
  .arc-snow {
    position: absolute; top: -10px;
    border-radius: 50%; background: rgba(255,255,255,0.9);
    animation: arc-snow-fall linear infinite;
  }
  @keyframes arc-snow-fall {
    from { transform: translateY(-10px) translateX(0); opacity: 0; }
    20%  { opacity: 1; }
    to   { transform: translateY(110vh) translateX(40px); opacity: 0.3; }
  }

  /* ── Fog layers ── */
  .arc-fog-layer {
    position: absolute; left: -20%; right: -20%;
    height: 80px;
    background: linear-gradient(90deg,
      transparent 0%, rgba(255,255,255,0.25) 30%,
      rgba(255,255,255,0.4) 50%, rgba(255,255,255,0.25) 70%, transparent 100%);
    border-radius: 50%;
    animation: arc-fog-drift ease-in-out infinite alternate;
  }
  @keyframes arc-fog-drift {
    from { transform: translateX(-5%); opacity: 0.5; }
    to   { transform: translateX(5%);  opacity: 0.9; }
  }

  /* ── Lightning ── */
  .arc-lightning {
    position: absolute; top: 0; left: 50%;
    width: 3px; height: 60px;
    background: linear-gradient(180deg, rgba(255,255,200,0.9) 0%, transparent 100%);
    clip-path: polygon(40% 0,60% 0,55% 45%,75% 45%,30% 100%,40% 55%,20% 55%);
    animation: arc-lightning-flash 6s ease-in-out infinite;
    opacity: 0;
  }
  @keyframes arc-lightning-flash {
    0%,48%,52%,54%,100% { opacity: 0; }
    49%,51%,53%          { opacity: 1; }
  }

  /* ── Nav ── */
  .arc-nav {
    position: fixed; top: 0; left: 0; right: 0; z-index: 200;
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 48px; height: 64px;
    transition: background 0.6s, border-color 0.6s, backdrop-filter 0.3s;
  }
  .arc-nav.dark {
    background: rgba(8,14,28,0.72);
    border-bottom: 1px solid rgba(255,255,255,0.07);
    backdrop-filter: blur(16px);
  }
  .arc-nav.light {
    background: rgba(255,255,255,0.28);
    border-bottom: 1px solid rgba(255,255,255,0.5);
    backdrop-filter: blur(16px);
  }

  /* ── Brand mark ── */
  .arc-brand {
    display: flex; align-items: center; gap: 10px;
  }
  .arc-logo-placeholder {
    width: 34px; height: 34px; border-radius: 8px;
    border: 1.5px dashed rgba(255,255,255,0.35);
    display: flex; align-items: center; justify-content: center;
    font-size: 9px; font-family: 'Space Grotesk', sans-serif;
    color: rgba(255,255,255,0.4); text-align: center; line-height: 1.3;
    flex-shrink: 0;
  }
  .arc-logo-placeholder.dark-bg {
    border-color: rgba(0,0,0,0.2);
    color: rgba(0,0,0,0.3);
  }
  .arc-wordmark {
    display: flex; align-items: baseline; line-height: 1;
  }
  .arc-wordmark-arc {
    font-family: 'Orbitron', monospace; font-weight: 900;
    font-size: 22px; letter-spacing: -0.5px;
    transition: color 0.6s;
  }
  .arc-wordmark-byline {
    font-family: 'Space Grotesk', sans-serif; font-weight: 400;
    font-size: 9px; letter-spacing: 1.5px;
    color: #a8c4e0; text-transform: uppercase;
    display: block; line-height: 1; margin-top: 2px;
  }
  .arc-nav.dark .arc-wordmark-arc { color: #ffffff; }
  .arc-nav.light .arc-wordmark-arc { color: #1a2a3a; }

  /* ── Nav buttons ── */
  .arc-nav-actions { display: flex; gap: 10px; align-items: center; }
  .arc-btn-ghost {
    padding: 7px 18px; border-radius: 6px; cursor: pointer;
    font-family: 'Space Grotesk', sans-serif; font-size: 14px; font-weight: 500;
    background: transparent; transition: all 0.2s;
  }
  .arc-nav.dark .arc-btn-ghost {
    border: 1px solid rgba(255,255,255,0.3); color: rgba(255,255,255,0.85);
  }
  .arc-nav.dark .arc-btn-ghost:hover {
    background: rgba(255,255,255,0.1); border-color: rgba(255,255,255,0.55);
  }
  .arc-nav.light .arc-btn-ghost {
    border: 1px solid rgba(0,0,0,0.2); color: #1a2a3a;
  }
  .arc-nav.light .arc-btn-ghost:hover {
    background: rgba(0,0,0,0.06); border-color: rgba(0,0,0,0.35);
  }
  .arc-btn-primary {
    padding: 8px 20px; border-radius: 6px; cursor: pointer;
    font-family: 'Space Grotesk', sans-serif; font-size: 14px; font-weight: 600;
    background: #2e75b6; border: none; color: #fff; transition: all 0.2s;
  }
  .arc-btn-primary:hover { background: #1a5fa0; transform: translateY(-1px); }

  /* ── Hero ── */
  .arc-hero {
    min-height: 100vh;
    display: flex; flex-direction: row;
    align-items: stretch;
    padding: 0;
    position: relative; overflow: hidden;
    transition: background 1.2s ease;
  }
  .arc-hero-left {
    flex: 0 0 50%; max-width: 50%;
    display: flex; flex-direction: column;
    justify-content: center; padding: 100px 6vw 80px 8vw;
    position: relative; z-index: 10;
  }
  .arc-hero-right {
    flex: 0 0 50%; max-width: 50%;
    display: flex; flex-direction: column;
    justify-content: center; padding: 100px 5vw 80px 3vw;
    position: relative; z-index: 10;
    overflow-y: auto;
  }

  /* ── Glass panel ── */
  .arc-glass {
    position: relative; z-index: 10;
    padding: 44px 48px 40px;
    border-radius: 20px;
    transition: all 0.6s ease;
  }
  .arc-glass.dark {
    background: rgba(8, 16, 32, 0.52);
    border: 1px solid rgba(255,255,255,0.12);
    backdrop-filter: blur(28px) saturate(1.4);
    -webkit-backdrop-filter: blur(28px) saturate(1.4);
    box-shadow: 0 24px 64px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.06);
  }
  .arc-glass.light {
    background: rgba(255, 255, 255, 0.38);
    border: 1px solid rgba(255,255,255,0.65);
    backdrop-filter: blur(24px) saturate(1.6);
    -webkit-backdrop-filter: blur(24px) saturate(1.6);
    box-shadow: 0 20px 60px rgba(0,50,100,0.18), inset 0 1px 0 rgba(255,255,255,0.7);
  }

  /* ── Hero brand in glass ── */
  .arc-hero-arc {
    font-family: 'Orbitron', monospace; font-weight: 900;
    font-size: clamp(52px, 8vw, 88px);
    letter-spacing: -2px; line-height: 1;
    margin-bottom: 4px;
    transition: color 0.6s;
  }
  .arc-glass.dark  .arc-hero-arc { color: #ffffff; }
  .arc-glass.light .arc-hero-arc { color: #0a1828; }

  .arc-hero-byline {
    display: block;
    font-family: 'Space Grotesk', sans-serif; font-weight: 400;
    font-size: clamp(11px, 1.2vw, 14px);
    letter-spacing: 2px; text-transform: uppercase;
    color: #a8c4e0;
    margin-top: 4px; margin-left: 2px;
    line-height: 1;
    transition: opacity 0.6s;
  }
  .arc-hero-tagline {
    font-family: 'Space Grotesk', sans-serif; font-weight: 600;
    font-size: clamp(13px, 1.5vw, 16px);
    letter-spacing: 3px; text-transform: uppercase;
    margin-bottom: 20px; transition: color 0.6s;
  }
  .arc-glass.dark  .arc-hero-tagline { color: rgba(255,255,255,0.65); }
  .arc-glass.light .arc-hero-tagline { color: rgba(10,24,40,0.82); }

  .arc-divider {
    width: 48px; height: 1.5px; border-radius: 1px;
    background: #f59e0b; margin-bottom: 20px; opacity: 0.8;
  }

  .arc-hero-desc {
    font-family: 'Space Grotesk', sans-serif; font-size: 15px;
    font-weight: 600; line-height: 1.7; margin-bottom: 32px; transition: color 0.6s;
  }
  .arc-glass.dark  .arc-hero-desc { color: rgba(255,255,255,0.72); }
  .arc-glass.light .arc-hero-desc { color: rgba(10,24,40,0.85); }

  /* ── Weather indicator ── */
  .arc-weather-badge {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 4px 12px; border-radius: 20px;
    font-size: 11px; font-family: 'Space Grotesk', sans-serif;
    font-weight: 500; letter-spacing: 0.3px;
    margin-bottom: 24px; transition: all 0.6s;
  }
  .arc-glass.dark  .arc-weather-badge {
    background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15);
    color: rgba(255,255,255,0.6);
  }
  .arc-glass.light .arc-weather-badge {
    background: rgba(0,0,0,0.06); border: 1px solid rgba(0,0,0,0.12);
    color: rgba(10,24,40,0.55);
  }
  .arc-weather-dot {
    width: 6px; height: 6px; border-radius: 50%; background: #f59e0b;
    animation: arc-dot-pulse 2.5s ease-in-out infinite;
  }
  @keyframes arc-dot-pulse {
    0%,100% { opacity: 1; transform: scale(1); }
    50%      { opacity: 0.4; transform: scale(0.7); }
  }

  /* ── Hero CTA buttons ── */
  .arc-hero-ctas { display: flex; gap: 12px; flex-wrap: wrap; }
  .arc-cta-primary {
    padding: 13px 28px; border-radius: 8px; cursor: pointer;
    font-family: 'Space Grotesk', sans-serif; font-size: 14px; font-weight: 600;
    background: #2e75b6; border: none; color: #fff;
    transition: all 0.2s; letter-spacing: 0.2px;
    box-shadow: 0 4px 20px rgba(46,117,182,0.45);
  }
  .arc-cta-primary:hover { background: #1a5fa0; transform: translateY(-2px); box-shadow: 0 8px 28px rgba(46,117,182,0.55); }
  .arc-cta-ghost {
    padding: 12px 24px; border-radius: 8px; cursor: pointer;
    font-family: 'Space Grotesk', sans-serif; font-size: 14px; font-weight: 500;
    background: transparent; transition: all 0.2s;
  }
  .arc-glass.dark  .arc-cta-ghost { border: 1px solid rgba(255,255,255,0.3); color: #fff; }
  .arc-glass.dark  .arc-cta-ghost:hover { background: rgba(255,255,255,0.08); border-color: rgba(255,255,255,0.55); }
  .arc-glass.light .arc-cta-ghost { border: 1px solid rgba(10,24,40,0.25); color: #1a2a3a; }
  .arc-glass.light .arc-cta-ghost:hover { background: rgba(10,24,40,0.06); border-color: rgba(10,24,40,0.45); }

  /* ── Scroll hint ── */
  .arc-scroll-hint {
    position: absolute; bottom: 36px; left: 50%; transform: translateX(-50%);
    display: flex; flex-direction: column; align-items: center; gap: 6px;
    z-index: 10; opacity: 0.55; transition: opacity 0.3s;
    cursor: pointer; background: none; border: none; padding: 8px;
  }
  .arc-scroll-hint:hover { opacity: 0.9; }
  .arc-scroll-hint span {
    font-size: 11px; letter-spacing: 2px; text-transform: uppercase;
    font-family: 'Space Grotesk', sans-serif; font-weight: 500;
    transition: color 0.6s;
  }
  .arc-scroll-hint.dark span { color: rgba(255,255,255,0.7); }
  .arc-scroll-hint.light span { color: rgba(10,24,40,0.6); }
  .arc-scroll-arrow {
    width: 20px; height: 20px; border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor; transform: rotate(45deg);
    animation: arc-arrow-bob 1.8s ease-in-out infinite;
  }
  @keyframes arc-arrow-bob {
    0%,100% { transform: rotate(45deg) translateY(0); }
    50%      { transform: rotate(45deg) translateY(4px); }
  }

  /* arc-tools class removed — tools are now in the hero right column */
  .arc-section-eyebrow {
    font-size: 11px; font-weight: 600; letter-spacing: 3px;
    text-transform: uppercase; color: #2e75b6; margin-bottom: 12px;
  }
  .arc-section-title {
    font-family: 'Space Grotesk', sans-serif; font-weight: 700;
    font-size: clamp(26px, 4vw, 38px); color: #0a1828;
    line-height: 1.2; margin-bottom: 14px; letter-spacing: -0.5px;
  }
  .arc-section-sub {
    font-size: 16px; color: #4a5568; line-height: 1.7;
    max-width: 620px; margin-bottom: 56px;
  }
  .arc-tools-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 24px;
  }

  /* ── Tool card ── */
  .arc-tool-card {
    background: #fff; border-radius: 16px;
    border: 1px solid #e8eef5;
    padding: 32px 28px;
    display: flex; flex-direction: column;
    transition: box-shadow 0.2s, transform 0.2s;
    position: relative; overflow: hidden;
  }
  .arc-tool-card.live {
    border-top: 3px solid #2e75b6;
    box-shadow: 0 4px 20px rgba(46,117,182,0.1);
  }
  .arc-tool-card.live:hover {
    box-shadow: 0 12px 36px rgba(46,117,182,0.18);
    transform: translateY(-3px);
  }
  .arc-tool-card.soon { opacity: 0.75; }
  .arc-tool-card.soon:hover { box-shadow: 0 4px 16px rgba(0,0,0,0.06); }
  .arc-tool-card.soon .arc-tool-card-name { color: #4a5568; font-weight: 700; }
  .arc-tool-card.soon .arc-tool-one-liner { color: #718096; font-weight: 500; }
  .arc-tool-card.soon .arc-tool-bullets li { color: #4a5568; font-weight: 600; }
  /* Dark variant — tool cards in hero on dark backgrounds */
  .arc-hero-right.dark-cards .arc-tool-card {
    background: rgba(255,255,255,0.07);
    border-color: rgba(255,255,255,0.12);
    color: #fff;
  }
  .arc-hero-right.dark-cards .arc-tool-card.live {
    border-top: 3px solid #2e75b6;
    box-shadow: 0 4px 20px rgba(46,117,182,0.2);
  }
  .arc-hero-right.dark-cards .arc-tool-card-name { color: #fff; }
  .arc-hero-right.dark-cards .arc-tool-one-liner { color: rgba(255,255,255,0.5); }
  .arc-hero-right.dark-cards .arc-tool-bullets li { color: rgba(255,255,255,0.8); }
  .arc-hero-right.dark-cards .arc-tool-bullets li::before { background: #7eb8e8; }
  .arc-hero-right.dark-cards .arc-tool-card.soon { opacity: 0.65; }
  .arc-hero-right.dark-cards .arc-tool-card.soon .arc-tool-card-name { color: rgba(255,255,255,0.8); font-weight: 700; }
  .arc-hero-right.dark-cards .arc-tool-card.soon .arc-tool-bullets li { color: rgba(255,255,255,0.75); font-weight: 600; }
  .arc-hero-right.dark-cards .arc-tool-badge-live {
    background: rgba(46,117,182,0.25); color: #7eb8e8;
  }
  .arc-hero-right.dark-cards .arc-tool-badge-soon {
    background: rgba(245,158,11,0.15); color: #fbbf24;
  }
  .arc-tool-card-emoji { font-size: 32px; margin-bottom: 16px; line-height: 1; }
  .arc-tool-card-name {
    font-family: 'Space Grotesk', sans-serif; font-weight: 700;
    font-size: 20px; color: #0a1828; margin-bottom: 4px;
  }
  .arc-tool-badge-live {
    display: inline-block; padding: 2px 10px; border-radius: 20px;
    background: #e6f4ff; color: #1a6baf; font-size: 11px; font-weight: 600;
    letter-spacing: 0.3px; margin-bottom: 8px;
  }
  .arc-tool-badge-soon {
    display: inline-block; padding: 2px 10px; border-radius: 20px;
    background: #fef3c7; color: #92400e; font-size: 11px; font-weight: 600;
    letter-spacing: 0.3px; margin-bottom: 8px;
  }
  .arc-tool-one-liner {
    font-size: 13px; color: #718096; margin-bottom: 20px; line-height: 1.5;
  }
  .arc-tool-bullets { list-style: none; margin-bottom: 24px; flex: 1; }
  .arc-tool-bullets li {
    font-size: 13.5px; color: #2d3748; padding: 5px 0;
    display: flex; align-items: flex-start; gap: 8px; line-height: 1.5;
  }
  .arc-tool-bullets li::before {
    content: ''; flex-shrink: 0;
    width: 6px; height: 6px; border-radius: 50%;
    background: #2e75b6; margin-top: 6px;
  }
  .arc-tool-card.soon .arc-tool-bullets li::before { background: #9ca3af; }
  .arc-know-more-btn {
    margin-top: auto; padding: 11px 0; border-radius: 8px; cursor: pointer;
    font-family: 'Space Grotesk', sans-serif; font-size: 14px; font-weight: 600;
    border: none; transition: all 0.2s; letter-spacing: 0.2px;
  }
  .arc-tool-card.live .arc-know-more-btn {
    background: #2e75b6; color: #fff;
    box-shadow: 0 2px 12px rgba(46,117,182,0.3);
  }
  .arc-tool-card.live .arc-know-more-btn:hover {
    background: #1a5fa0; transform: translateY(-1px);
    box-shadow: 0 6px 20px rgba(46,117,182,0.4);
  }
  .arc-tool-card.soon .arc-know-more-btn {
    background: #f4f6f8; color: #718096;
  }
  .arc-tool-card.soon .arc-know-more-btn:hover { background: #eaecef; }

  /* ── Contact section — contrast to hero ── */
  .arc-contact {
    padding: 100px 8vw;
    transition: background 1.2s ease;
  }
  /* Dark contact (when hero is light) */
  .arc-contact.contact-dark {
    background: #0a1828;
  }
  .arc-contact.contact-dark .arc-section-eyebrow { color: #7eb8e8; }
  .arc-contact.contact-dark .arc-section-title   { color: #ffffff; }
  .arc-contact.contact-dark .arc-section-sub     { color: rgba(255,255,255,0.55); margin-bottom: 0; }
  /* Light contact (when hero is dark) */
  .arc-contact.contact-light {
    background: #f8fafc;
    border-top: 1px solid #e8eef5;
  }
  .arc-contact.contact-light .arc-section-eyebrow { color: #2e75b6; }
  .arc-contact.contact-light .arc-section-title   { color: #0a1828; }
  .arc-contact.contact-light .arc-section-sub     { color: #4a5568; margin-bottom: 0; }
  .arc-contact.contact-light .arc-contact-info-label { color: rgba(10,24,40,0.45); }
  .arc-contact.contact-light .arc-contact-info-value { color: #1a2a3a; }
  .arc-contact.contact-light .arc-contact-info-icon {
    background: rgba(46,117,182,0.1); border-color: rgba(46,117,182,0.2);
  }
  .arc-contact-grid {
    display: grid; grid-template-columns: 1fr 1.2fr; gap: 64px; align-items: start;
  }
  .arc-contact-info { margin-top: 36px; display: flex; flex-direction: column; gap: 20px; }
  .arc-contact-info-item {
    display: flex; align-items: flex-start; gap: 14px;
  }
  .arc-contact-info-icon {
    width: 38px; height: 38px; border-radius: 10px;
    background: rgba(46,117,182,0.2); border: 1px solid rgba(46,117,182,0.3);
    display: flex; align-items: center; justify-content: center; font-size: 16px;
    flex-shrink: 0;
  }
  .arc-contact-info-label { font-size: 11px; color: rgba(255,255,255,0.38); font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; margin-bottom: 2px; }
  .arc-contact-info-value { font-size: 14px; color: rgba(255,255,255,0.8); font-weight: 500; }

  /* ── Form glass ── */
  .arc-form-glass {
    border-radius: 16px; padding: 36px; backdrop-filter: blur(12px);
    transition: background 1.2s, border-color 1.2s;
  }
  .contact-dark  .arc-form-glass {
    background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1);
  }
  .contact-light .arc-form-glass {
    background: #ffffff; border: 1px solid #e2e8f0;
    box-shadow: 0 4px 24px rgba(0,0,0,0.06);
  }
  /* Light form inputs */
  .contact-light .arc-form-label   { color: rgba(10,24,40,0.55); }
  .contact-light .arc-form-input   { border-color: #e2e8f0; background: #f8fafc; color: #1a2a3a; }
  .contact-light .arc-form-input::placeholder { color: rgba(10,24,40,0.3); }
  .contact-light .arc-form-input:focus { border-color: #2e75b6; background: #fff; }
  .contact-light .arc-form-textarea { border-color: #e2e8f0; background: #f8fafc; color: #1a2a3a; }
  .contact-light .arc-form-textarea::placeholder { color: rgba(10,24,40,0.3); }
  .contact-light .arc-form-textarea:focus { border-color: #2e75b6; background: #fff; }
  .contact-light .arc-form-success { background: #e6f4ff; border-color: #bfdbfe; color: #1e40af; }
  .arc-form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .arc-form-field { margin-bottom: 16px; }
  .arc-form-label { display: block; font-size: 11px; font-weight: 600; color: rgba(255,255,255,0.45); margin-bottom: 7px; letter-spacing: 0.5px; text-transform: uppercase; }
  .arc-form-input {
    width: 100%; padding: 11px 14px; border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.15);
    background: rgba(255,255,255,0.07);
    font-family: 'Space Grotesk', sans-serif; font-size: 14px; color: #fff;
    outline: none; transition: border-color 0.2s, background 0.2s;
  }
  .arc-form-input::placeholder { color: rgba(255,255,255,0.25); }
  .arc-form-input:focus { border-color: rgba(46,117,182,0.6); background: rgba(255,255,255,0.1); }
  .arc-form-textarea {
    width: 100%; padding: 11px 14px; border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.15);
    background: rgba(255,255,255,0.07);
    font-family: 'Space Grotesk', sans-serif; font-size: 14px; color: #fff;
    outline: none; resize: vertical; min-height: 100px;
    transition: border-color 0.2s, background 0.2s;
  }
  .arc-form-textarea::placeholder { color: rgba(255,255,255,0.25); }
  .arc-form-textarea:focus { border-color: rgba(46,117,182,0.6); background: rgba(255,255,255,0.1); }
  .arc-form-submit {
    width: 100%; padding: 13px; border-radius: 8px; cursor: pointer;
    font-family: 'Space Grotesk', sans-serif; font-size: 15px; font-weight: 600;
    background: #2e75b6; border: none; color: #fff;
    transition: all 0.2s;
    box-shadow: 0 4px 20px rgba(46,117,182,0.4);
  }
  .arc-form-submit:hover:not(:disabled) { background: #1a5fa0; transform: translateY(-1px); }
  .arc-form-submit:disabled { opacity: 0.6; cursor: not-allowed; }
  .arc-form-error {
    padding: 10px 14px; border-radius: 7px; margin-bottom: 14px;
    background: rgba(197,48,48,0.18); border: 1px solid rgba(252,165,165,0.3);
    color: #fca5a5; font-size: 13px;
  }
  .arc-form-success {
    padding: 20px; border-radius: 10px;
    background: rgba(46,117,182,0.15); border: 1px solid rgba(46,117,182,0.3);
    color: rgba(255,255,255,0.85); font-size: 14px; line-height: 1.6;
  }

  /* ── Footer — mirrors contact contrast ── */
  .arc-footer {
    padding: 28px 8vw;
    display: flex; align-items: center; justify-content: space-between;
    flex-wrap: wrap; gap: 14px;
    transition: background 1.2s;
  }
  .arc-footer.footer-dark {
    background: #040c18; border-top: 1px solid rgba(255,255,255,0.04);
  }
  .arc-footer.footer-dark .arc-footer-copy  { color: rgba(255,255,255,0.28); }
  .arc-footer.footer-dark .arc-footer-brand { color: rgba(255,255,255,0.18); }
  .arc-footer.footer-light {
    background: #f0f4f8; border-top: 1px solid #e2e8f0;
  }
  .arc-footer.footer-light .arc-footer-copy  { color: rgba(10,24,40,0.35); }
  .arc-footer.footer-light .arc-footer-brand { color: rgba(10,24,40,0.22); }
  .arc-footer-copy { font-size: 12px; }
  .arc-footer-brand {
    font-family: 'Orbitron', monospace; font-size: 12px;
    font-weight: 700; letter-spacing: 1px;
  }
  .arc-footer-brand span { font-family: 'Space Grotesk', sans-serif; font-weight: 300; color: #f59e0b; font-size: 10px; }

  /* ── Login modal ── */
  .arc-login-modal {
    position: fixed; inset: 0; z-index: 500;
    display: flex; align-items: center; justify-content: center;
  }
  .arc-login-backdrop {
    position: absolute; inset: 0;
    backdrop-filter: blur(8px) saturate(1.3);
    -webkit-backdrop-filter: blur(8px) saturate(1.3);
  }
  .arc-login-card {
    position: relative; z-index: 1;
    width: 100%; max-width: 400px; margin: 20px;
    border-radius: 16px; padding: 40px 36px;
    animation: arc-modal-in 0.22s ease;
    transition: background 0.4s, border-color 0.4s;
  }
  .arc-login-card.modal-dark {
    background: rgba(8,16,36,0.92);
    border: 1px solid rgba(255,255,255,0.12);
    box-shadow: 0 32px 80px rgba(0,0,0,0.6);
    backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
  }
  .arc-login-card.light {
    background: rgba(255,255,255,0.72);
    border: 1px solid rgba(255,255,255,0.8);
    box-shadow: 0 24px 64px rgba(0,50,100,0.25);
    backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
  }
  /* Light card overrides */
  .arc-login-card.light .arc-login-title  { color: #0a1828; }
  .arc-login-card.light .arc-login-sub    { color: rgba(10,24,40,0.55); }
  .arc-login-card.light .arc-login-label  { color: rgba(10,24,40,0.5); }
  .arc-login-card.light .arc-login-input  {
    border-color: rgba(10,24,40,0.18); background: rgba(255,255,255,0.7); color: #0a1828;
  }
  .arc-login-card.light .arc-login-input::placeholder { color: rgba(10,24,40,0.3); }
  .arc-login-card.light .arc-login-input:focus { border-color: rgba(46,117,182,0.5); background: rgba(255,255,255,0.9); }
  .arc-login-card.light .arc-login-forgot { color: rgba(10,24,40,0.45); }
  .arc-login-card.light .arc-login-forgot:hover { color: #0a1828; }
  .arc-login-card.light .arc-login-close  {
    background: rgba(10,24,40,0.08); border-color: rgba(10,24,40,0.15); color: rgba(10,24,40,0.6);
  }
  .arc-login-card.light .arc-login-close:hover { background: rgba(10,24,40,0.15); color: #0a1828; }
  @keyframes arc-modal-in {
    from { opacity: 0; transform: scale(0.95) translateY(10px); }
    to   { opacity: 1; transform: scale(1) translateY(0); }
  }
  .arc-login-close {
    position: absolute; top: 14px; right: 14px;
    width: 30px; height: 30px; border-radius: 50%;
    background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.18);
    cursor: pointer; font-size: 15px; color: rgba(255,255,255,0.65);
    display: flex; align-items: center; justify-content: center;
    transition: background 0.2s;
  }
  .arc-login-close:hover { background: rgba(255,255,255,0.2); color: #fff; }
  .arc-login-title {
    font-family: 'Space Grotesk', sans-serif; font-weight: 700;
    font-size: 22px; color: #fff; margin-bottom: 4px; letter-spacing: -0.3px;
  }
  .arc-login-sub { font-size: 13px; color: rgba(255,255,255,0.48); margin-bottom: 28px; }
  .arc-login-label { display: block; font-size: 11px; font-weight: 600; color: rgba(255,255,255,0.45); margin-bottom: 6px; letter-spacing: 0.4px; text-transform: uppercase; }
  .arc-login-input {
    width: 100%; padding: 11px 14px; border-radius: 8px; margin-bottom: 14px;
    border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.07);
    font-family: 'Space Grotesk', sans-serif; font-size: 14px; color: #fff; outline: none;
    transition: border-color 0.2s, background 0.2s;
  }
  .arc-login-input::placeholder { color: rgba(255,255,255,0.26); }
  .arc-login-input:focus { border-color: rgba(46,117,182,0.6); background: rgba(255,255,255,0.11); }
  .arc-login-btn {
    width: 100%; padding: 12px; border-radius: 8px; cursor: pointer;
    font-family: 'Space Grotesk', sans-serif; font-size: 15px; font-weight: 600;
    background: #2e75b6; border: 1px solid rgba(46,117,182,0.5);
    color: #fff; transition: all 0.2s; margin-bottom: 12px;
    box-shadow: 0 4px 16px rgba(46,117,182,0.3);
  }
  .arc-login-btn:hover:not(:disabled) { background: #1a5fa0; transform: translateY(-1px); }
  .arc-login-btn:disabled { opacity: 0.65; cursor: not-allowed; }
  .arc-login-forgot {
    width: 100%; background: none; border: none; cursor: pointer;
    font-family: 'Space Grotesk', sans-serif; font-size: 13px;
    color: rgba(255,255,255,0.45); text-align: center; padding: 4px;
    transition: color 0.2s;
  }
  .arc-login-forgot:hover { color: rgba(255,255,255,0.8); }
  .arc-login-error {
    padding: 10px 14px; border-radius: 7px; margin-bottom: 14px;
    background: rgba(197,48,48,0.18); border: 1px solid rgba(252,165,165,0.3);
    color: #fca5a5; font-size: 13px;
  }
  .arc-login-info {
    padding: 10px 14px; border-radius: 7px; margin-bottom: 14px;
    background: rgba(46,117,182,0.18); border: 1px solid rgba(46,117,182,0.35);
    color: rgba(255,255,255,0.82); font-size: 13px;
  }

  /* ── Tool detail panel ── */
  .arc-overlay-backdrop {
    position: fixed; inset: 0;
    backdrop-filter: blur(8px) saturate(1.3);
    -webkit-backdrop-filter: blur(8px) saturate(1.3);
    z-index: 300;
  }
  .arc-tool-detail {
    position: fixed; top: 0; right: 0; bottom: 0; width: min(520px,100vw);
    border-left: 1px solid rgba(255,255,255,0.08);
    z-index: 301; overflow-y: auto; display: flex; flex-direction: column;
    animation: arc-panel-in 0.28s ease;
    transition: background 0.6s;
  }
  @keyframes arc-panel-in {
    from { transform: translateX(40px); opacity: 0; }
    to   { transform: translateX(0);    opacity: 1; }
  }
  .arc-detail-header { padding: 32px 32px 24px; position: relative; }
  .arc-tool-detail.panel-light .arc-detail-header { border-bottom: 1px solid rgba(10,24,40,0.1); }
  .arc-tool-detail.panel-dark .arc-detail-header { border-bottom: 1px solid rgba(255,255,255,0.08); }
  .arc-detail-close {
    position: absolute; top: 16px; right: 16px;
    width: 32px; height: 32px; border-radius: 50%;
    cursor: pointer; font-size: 16px;
    display: flex; align-items: center; justify-content: center;
    transition: background 0.2s;
  }
  .arc-tool-detail.panel-light .arc-detail-close { background: rgba(10,24,40,0.08); border: 1px solid rgba(10,24,40,0.14); color: rgba(10,24,40,0.6); }
  .arc-tool-detail.panel-dark .arc-detail-close { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: rgba(255,255,255,0.6); }
  .arc-detail-close:hover { opacity: 0.85; }
  .arc-detail-tool-name { font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 24px; margin-bottom: 4px; }
  .arc-tool-detail.panel-light .arc-detail-tool-name { color: #0a1828; }
  .arc-tool-detail.panel-dark .arc-detail-tool-name { color: #fff; }
  .arc-detail-one-liner { font-size: 14px; margin-bottom: 14px; }
  .arc-tool-detail.panel-light .arc-detail-one-liner { color: rgba(10,24,40,0.55); }
  .arc-tool-detail.panel-dark .arc-detail-one-liner { color: rgba(255,255,255,0.5); }
  .arc-detail-desc { font-size: 14px; line-height: 1.7; }
  .arc-tool-detail.panel-light .arc-detail-desc { color: rgba(10,24,40,0.75); }
  .arc-tool-detail.panel-dark .arc-detail-desc { color: rgba(255,255,255,0.65); }
  .arc-detail-body { padding: 28px 32px; flex: 1; }
  .arc-features-title { font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 20px; }
  .arc-tool-detail.panel-light .arc-features-title { color: rgba(10,24,40,0.38); }
  .arc-tool-detail.panel-dark .arc-features-title { color: rgba(255,255,255,0.35); }
  .arc-features-grid { display: flex; flex-direction: column; gap: 18px; }
  .arc-feature-item { display: flex; align-items: flex-start; gap: 14px; }
  .arc-feature-icon {
    width: 38px; height: 38px; border-radius: 10px; font-size: 18px;
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .arc-tool-detail.panel-light .arc-feature-icon { background: rgba(46,117,182,0.1); border: 1px solid rgba(46,117,182,0.2); }
  .arc-tool-detail.panel-dark .arc-feature-icon { background: rgba(46,117,182,0.18); border: 1px solid rgba(46,117,182,0.25); }
  .arc-feature-title { font-size: 14px; font-weight: 600; margin-bottom: 3px; }
  .arc-tool-detail.panel-light .arc-feature-title { color: #0a1828; }
  .arc-tool-detail.panel-dark .arc-feature-title { color: #fff; }
  .arc-feature-detail { font-size: 13px; line-height: 1.6; }
  .arc-tool-detail.panel-light .arc-feature-detail { color: rgba(10,24,40,0.6); }
  .arc-tool-detail.panel-dark .arc-feature-detail { color: rgba(255,255,255,0.55); }
  .arc-detail-cta-bar {
    padding: 20px 32px;
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
  }
  .arc-tool-detail.panel-light .arc-detail-cta-bar { border-top: 1px solid rgba(10,24,40,0.1); }
  .arc-tool-detail.panel-dark .arc-detail-cta-bar { border-top: 1px solid rgba(255,255,255,0.08); }
  .arc-detail-cta-note { font-size: 13px; flex: 1; }
  .arc-tool-detail.panel-light .arc-detail-cta-note { color: rgba(10,24,40,0.5); }
  .arc-tool-detail.panel-dark .arc-detail-cta-note { color: rgba(255,255,255,0.45); }

  /* ── Responsive ── */
  @media (max-width: 900px) {
    .arc-nav { padding: 0 20px; }
    .arc-hero { flex-direction: column; }
    .arc-hero-left  { flex: none; width: 100%; max-width: 100%; padding: 100px 6vw 40px; }
    .arc-hero-right { flex: none; width: 100%; max-width: 100%; padding: 0 6vw 60px; }
    .arc-glass { padding: 32px 24px 28px; }
    .arc-contact { padding: 70px 5vw; }
    .arc-contact-grid { grid-template-columns: 1fr; gap: 40px; }
    .arc-form-row { grid-template-columns: 1fr; }
    .arc-footer { padding: 20px; }
    .arc-scroll-hint { display: none; }
  }
`

// ── Weather Canvas — renders animated background elements ─────────
function WeatherCanvas({ stateKey }) {
  const state = WEATHER_STATES[stateKey] || WEATHER_STATES.default
  const { extra } = state

  const sunVisible   = extra === 'sun'
  const cloudsLight  = extra === 'clouds_light' || extra === 'sun'
  const cloudsHeavy  = extra === 'clouds_heavy'
  const rainLight    = extra === 'rain_light'
  const rainHeavy    = extra === 'rain_heavy' || extra === 'rain_night'
  const storm        = extra === 'storm'
  const snowVisible  = extra === 'snow'
  const fogVisible   = extra === 'fog'
  const starsVisible = extra === 'stars'

  const rainDrops  = rainLight ? 40 : rainHeavy ? 80 : storm ? 100 : 0
  const snowFlakes = snowVisible ? 35 : 0
  const starCount  = starsVisible ? 60 : 0

  return (
    <div className="arc-hero-canvas">
      {/* Sun */}
      {sunVisible && <div className="arc-sun" />}

      {/* Light clouds */}
      {cloudsLight && [
        { w:120, h:40, top:'18%', dur:45,  del:0   },
        { w:80,  h:28, top:'28%', dur:60,  del:12  },
        { w:150, h:50, top:'12%', dur:55,  del:25  },
        { w:60,  h:22, top:'35%', dur:40,  del:8   },
      ].map((c, i) => (
        <div key={i} className="arc-cloud" style={{
          width:c.w, height:c.h, top:c.top,
          animationDuration:`${c.dur}s`, animationDelay:`-${c.del}s`,
          opacity: 0.75,
        }}/>
      ))}

      {/* Heavy clouds */}
      {cloudsHeavy && [
        { w:220, h:70,  top:'8%',  dur:80,  del:0  },
        { w:180, h:55,  top:'18%', dur:95,  del:20 },
        { w:260, h:80,  top:'4%',  dur:70,  del:35 },
        { w:140, h:45,  top:'26%', dur:110, del:10 },
        { w:200, h:65,  top:'14%', dur:90,  del:50 },
      ].map((c, i) => (
        <div key={i} className="arc-cloud" style={{
          width:c.w, height:c.h, top:c.top,
          background: 'rgba(100,120,140,0.6)',
          animationDuration:`${c.dur}s`, animationDelay:`-${c.del}s`,
        }}/>
      ))}

      {/* Rain drops */}
      {Array.from({ length: rainDrops }).map((_, i) => (
        <div key={i} className="arc-rain-drop" style={{
          left: `${(i / rainDrops) * 110 - 5}%`,
          height: `${12 + Math.random() * 16}px`,
          opacity: 0.4 + Math.random() * 0.4,
          animationDuration: `${0.5 + Math.random() * 0.6}s`,
          animationDelay: `${-Math.random() * 1.5}s`,
        }}/>
      ))}

      {/* Lightning */}
      {storm && <div className="arc-lightning" style={{ left: `${30 + Math.random() * 40}%` }}/>}

      {/* Snow */}
      {Array.from({ length: snowFlakes }).map((_, i) => (
        <div key={i} className="arc-snow" style={{
          left: `${Math.random() * 100}%`,
          width: `${3 + Math.random() * 5}px`,
          height: `${3 + Math.random() * 5}px`,
          opacity: 0.6 + Math.random() * 0.4,
          animationDuration: `${4 + Math.random() * 6}s`,
          animationDelay: `${-Math.random() * 8}s`,
        }}/>
      ))}

      {/* Stars */}
      {Array.from({ length: starCount }).map((_, i) => (
        <div key={i} className="arc-star" style={{
          left: `${Math.random() * 100}%`,
          top: `${Math.random() * 65}%`,
          width: `${1 + Math.random() * 2.5}px`,
          height: `${1 + Math.random() * 2.5}px`,
          animationDuration: `${1.5 + Math.random() * 3}s`,
          animationDelay: `${-Math.random() * 4}s`,
        }}/>
      ))}

      {/* Fog */}
      {fogVisible && [
        { top:'30%', delay:0,   dur:12 },
        { top:'45%', delay:4,   dur:16 },
        { top:'58%', delay:8,   dur:14 },
        { top:'70%', delay:2,   dur:18 },
      ].map((f, i) => (
        <div key={i} className="arc-fog-layer" style={{
          top: f.top,
          animationDuration: `${f.dur}s`,
          animationDelay: `${-f.delay}s`,
        }}/>
      ))}
    </div>
  )
}

// ── Login modal ───────────────────────────────────────────────────
function LoginModal({ onClose, weatherBg, isDark }) {
  const { login } = useAuth()
  const navigate  = useNavigate()

  const [mode,        setMode]        = useState('login')
  const [email,       setEmail]       = useState('')
  const [password,    setPassword]    = useState('')
  const [forgotEmail, setForgotEmail] = useState('')
  const [isLoading,   setIsLoading]   = useState(false)
  const [error,       setError]       = useState('')
  const [info,        setInfo]        = useState('')

  const handleLogin = async () => {
    setError('')
    if (!email || !password) { setError('Please enter your email and password'); return }
    setIsLoading(true)
    try {
      const { redirectTo } = await login(email, password)
      onClose()
      navigate(redirectTo || '/tool-launcher')
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please try again.')
    } finally { setIsLoading(false) }
  }

  const handleForgot = async () => {
    setError('')
    if (!forgotEmail) { setError('Please enter your email address'); return }
    setIsLoading(true)
    try {
      await forgotPassword({ email: forgotEmail })
      setInfo('If this email is registered, a temporary password has been sent to your inbox.')
      setMode('forgot_sent')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed. Please try again.')
    } finally { setIsLoading(false) }
  }

  return (
    <div className="arc-login-modal">
      <div
        className="arc-login-backdrop"
        onClick={onClose}
        style={{
          background: weatherBg
            ? weatherBg.replace(/linear-gradient/g, 'linear-gradient')
            : 'rgba(4,10,22,0.8)',
          opacity: 0.92,
        }}
      />
      <div className={`arc-login-card ${isDark ? 'modal-dark' : 'light'}`}>
        <button className="arc-login-close" onClick={onClose}>✕</button>

        {mode === 'login' && (
          <>
            <div className="arc-login-title">Welcome back</div>
            <div className="arc-login-sub">Sign in to your Arc account</div>
            {error && <div className="arc-login-error">❌ {error}</div>}
            <label className="arc-login-label">Email Address</label>
            <input className="arc-login-input" type="email" value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
              placeholder="you@company.com" disabled={isLoading} />
            <label className="arc-login-label">Password</label>
            <input className="arc-login-input" type="password" value={password}
              onChange={e => setPassword(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
              placeholder="••••••••" disabled={isLoading} />
            <button className="arc-login-btn" onClick={handleLogin} disabled={isLoading}>
              {isLoading ? 'Signing in...' : 'Sign In'}
            </button>
            <button className="arc-login-forgot"
              onClick={() => { setMode('forgot'); setError(''); setForgotEmail(email) }}>
              Forgot your password?
            </button>
          </>
        )}

        {mode === 'forgot' && (
          <>
            <div className="arc-login-title">Reset Password</div>
            <div className="arc-login-sub">We'll send a temporary password to your inbox</div>
            {error && <div className="arc-login-error">❌ {error}</div>}
            <label className="arc-login-label">Email Address</label>
            <input className="arc-login-input" type="email" value={forgotEmail}
              onChange={e => setForgotEmail(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleForgot()}
              placeholder="you@company.com" disabled={isLoading} />
            <button className="arc-login-btn" onClick={handleForgot} disabled={isLoading}>
              {isLoading ? 'Sending...' : 'Send Temporary Password'}
            </button>
            <button className="arc-login-forgot"
              onClick={() => { setMode('login'); setError('') }}>
              ← Back to Sign In
            </button>
          </>
        )}

        {mode === 'forgot_sent' && (
          <>
            <div className="arc-login-title">📧 Check Your Inbox</div>
            <div className="arc-login-sub" style={{ marginBottom: 20 }}> </div>
            <div className="arc-login-info">{info}</div>
            <button className="arc-login-btn"
              onClick={() => { setMode('login'); setInfo(''); setForgotEmail('') }}>
              Back to Sign In
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ── Tool detail panel ─────────────────────────────────────────────
function ToolDetailPanel({ tool, onClose, onConnectClick, weatherBg, isDark }) {
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  return (
    <>
      <div
        className="arc-overlay-backdrop"
        onClick={onClose}
        style={{
          background: weatherBg ? weatherBg : 'rgba(4,10,22,0.75)',
          opacity: 0.88,
        }}
      />
      <div
        className={`arc-tool-detail ${isDark ? 'panel-dark' : 'panel-light'}`}
        role="dialog"
        aria-label={`${tool.name} details`}
        style={{
          background: isDark ? 'rgba(8,16,36,0.96)' : 'rgba(240,248,255,0.97)',
          borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,80,160,0.12)',
          backdropFilter: 'blur(24px)',
        }}
      >
        <div className="arc-detail-header" style={{ position: 'relative' }}>
          <button className="arc-detail-close" onClick={onClose}>✕</button>
          <div style={{ fontSize: 32, marginBottom: 12 }}>{tool.emoji}</div>
          <div className="arc-detail-tool-name">{tool.name}</div>
          <div className="arc-detail-one-liner">{tool.oneLiner}</div>
          {tool.status === 'coming_soon' && (
            <div style={{ display: 'inline-block', padding: '3px 12px', borderRadius: 20,
                          background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.3)',
                          fontSize: 11, color: '#fbbf24', fontWeight: 600, marginBottom: 10 }}>
              Coming Soon
            </div>
          )}
          <div className="arc-detail-desc">{tool.description}</div>
        </div>

        <div className="arc-detail-body">
          <div className="arc-features-title">Key Features</div>
          <div className="arc-features-grid">
            {tool.features.map((f, i) => (
              <div className="arc-feature-item" key={i}>
                <div className="arc-feature-icon">{f.icon}</div>
                <div>
                  <div className="arc-feature-title">{f.title}</div>
                  <div className="arc-feature-detail">{f.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="arc-detail-cta-bar">
          <div className="arc-detail-cta-note">
            {tool.status === 'live'
              ? 'Ready to start? Sign in or connect with us.'
              : 'Coming soon — connect with us to be notified.'}
          </div>
          <button className="arc-btn-primary" onClick={() => { onClose(); onConnectClick() }}>
            Connect with Us
          </button>
        </div>
      </div>
    </>
  )
}

// ── Main LandingPage ──────────────────────────────────────────────
export default function LandingPage() {
  const contactRef = useRef(null)

  const [showLogin,     setShowLogin]     = useState(false)
  const [selectedTool,  setSelectedTool]  = useState(null)
  const [weatherState,  setWeatherState]  = useState('default')
  const [weatherLabel,  setWeatherLabel]  = useState('')
  const [cityName,      setCityName]      = useState('')
  const [weatherLoaded, setWeatherLoaded] = useState(false)

  const [form,          setForm]          = useState({ name:'', phone:'', email:'', message:'' })
  const [isSubmitting,  setIsSubmitting]  = useState(false)
  const [submitSuccess, setSubmitSuccess] = useState(false)
  const [submitError,   setSubmitError]   = useState('')

  // ── Inject CSS ──────────────────────────────────────────────────
  useEffect(() => {
    const id = 'arcs-landing-styles'
    if (!document.getElementById(id)) {
      const style = document.createElement('style')
      style.id = id
      style.textContent = GLOBAL_CSS
      document.head.appendChild(style)
    }
    return () => { document.getElementById(id)?.remove() }
  }, [])

  // ── Weather fetch ───────────────────────────────────────────────
  useEffect(() => {
    const fetchWeather = async (lat, lon) => {
      try {
        // 1. Get weather code from Open-Meteo
        const wRes  = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,is_day&forecast_days=1`
        )
        const wData = await wRes.json()
        const code  = wData.current?.weather_code ?? 0
        const isDay = wData.current?.is_day === 1

        // 2. Reverse-geocode city name (nominatim, no key needed)
        try {
          const gRes  = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`
          )
          const gData = await gRes.json()
          const city  = gData.address?.city || gData.address?.town || gData.address?.state || ''
          setCityName(city)
        } catch { /* city name is cosmetic — ignore if it fails */ }

        const key   = codeToState(code, !isDay)
        const state = WEATHER_STATES[key] || WEATHER_STATES.default
        setWeatherState(key)
        setWeatherLabel(state.label)
        setWeatherLoaded(true)
      } catch {
        // API error — stay on default
        setWeatherLoaded(true)
      }
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => fetchWeather(pos.coords.latitude, pos.coords.longitude),
        ()  => { setWeatherLoaded(true) }  // denied → fallback default (clear sky)
      )
    } else {
      setWeatherLoaded(true)
    }
  }, [])

  const currentWeather = WEATHER_STATES[weatherState] || WEATHER_STATES.default
  const isDark         = currentWeather.isDark
  const glassClass     = isDark ? 'dark' : 'light'
  const navClass       = isDark ? 'dark' : 'light'

  const scrollToContact = () =>
    contactRef.current?.scrollIntoView({ behavior:'smooth', block:'start' })

  const handleFormChange   = (field, value) => setForm(f => ({ ...f, [field]: value }))
  const handleContactSubmit = async () => {
    setSubmitError('')
    if (!form.name.trim() || !form.email.trim()) { setSubmitError('Name and email are required.'); return }
    setIsSubmitting(true)
    try {
      await sendContactEnquiry(form)
      setSubmitSuccess(true)
      setForm({ name:'', phone:'', email:'', message:'' })
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Failed to send. Please try again.')
    } finally { setIsSubmitting(false) }
  }

  return (
    <div>

      {/* ── Nav ─────────────────────────────────────── */}
      <nav className={`arc-nav ${navClass}`}>
        <div className="arc-brand">
          {/* Logo placeholder — swap for <img> when logo is ready */}
          <div className="arc-logo-placeholder">
            logo
          </div>
          <div className="arc-wordmark" style={{ flexDirection:'column', gap:0 }}>
            <span className="arc-wordmark-arc">Arc</span>
            <span className="arc-wordmark-byline">by Sunserk</span>
          </div>
        </div>
        <div className="arc-nav-actions">
          <button className="arc-btn-ghost" onClick={scrollToContact}>Connect with Us</button>
          <button className="arc-btn-primary" onClick={() => setShowLogin(true)}>Sign In</button>
        </div>
      </nav>

      {/* ── Hero — two column: left=brand, right=tools ─── */}
      <section
        className="arc-hero"
        style={{ background: currentWeather.bg, transition: 'background 1.4s ease' }}
      >
        {weatherLoaded && <WeatherCanvas stateKey={weatherState} />}

        {/* LEFT — brand panel */}
        <div className="arc-hero-left">
          <div className={`arc-glass ${glassClass}`}>

            {/* Brand */}
            <div style={{ marginBottom: 12 }}>
              <span className="arc-hero-arc">Arc</span>
              <span className="arc-hero-byline">by Sunserk</span>
            </div>

            {/* Tagline */}
            <div className="arc-hero-tagline">From Complexity to Clarity</div>
            <div className="arc-divider" />

            {/* Sub-copy */}
            <p className="arc-hero-desc">
              Intelligent tools built to structure workflow
              and amplify outcomes.
            </p>

            {/* CTAs */}
            <div className="arc-hero-ctas">
              <button className="arc-cta-primary" onClick={() => setShowLogin(true)}>
                Sign In
              </button>
              <button className="arc-cta-ghost" onClick={scrollToContact}>
                Connect with Us →
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT — tool cards, same weather background */}
        <div className={`arc-hero-right ${isDark ? 'dark-cards' : ''}`}>
          <div style={{
            fontSize: 11, fontWeight: 600, letterSpacing: '2.5px',
            textTransform: 'uppercase', marginBottom: 20,
            color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(10,24,40,0.38)',
          }}>
            Our Tools
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap: 12 }}>
            {TOOLS.map(tool => (
              <div
                key={tool.code}
                className={`arc-tool-card ${tool.status === 'live' ? 'live' : 'soon'}`}
                style={{ padding: '16px 16px' }}
              >
                <div style={{ display:'flex', alignItems:'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 16 }}>{tool.emoji}</span>
                  <span className="arc-tool-card-name" style={{ fontSize: 13 }}>{tool.name}</span>
                  {tool.status === 'live'
                    ? <span className="arc-tool-badge-live">Live</span>
                    : <span className="arc-tool-badge-soon">Coming Soon</span>
                  }
                </div>
                <div className="arc-tool-one-liner" style={{ marginBottom: 10 }}>
                  {tool.oneLiner}
                </div>
                <ul className="arc-tool-bullets" style={{ marginBottom: 10 }}>
                  {tool.bullets.slice(0, 3).map((b, i) => <li key={i} style={{ fontSize: 11, padding: '3px 0' }}>{b}</li>)}
                </ul>
                <button
                  className="arc-know-more-btn"
                  style={{ padding: '7px 0', fontSize: 12 }}
                  onClick={() => setSelectedTool(tool)}
                >
                  Know More →
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Scroll hint — click scrolls to contact section */}
        <button
          className={`arc-scroll-hint ${glassClass}`}
          onClick={scrollToContact}
          aria-label="Scroll to explore"
        >
          <span>Explore</span>
          <div className="arc-scroll-arrow"
            style={{ color: isDark ? 'rgba(255,255,255,0.5)' : 'rgba(10,24,40,0.4)' }} />
        </button>
      </section>

      {/* ── Contact section ───────────────────────────── */}
      <section className={`arc-contact ${isDark ? "contact-light" : "contact-dark"}`} ref={contactRef}>
        <div className="arc-contact-grid">
          <div>
            <div className="arc-section-eyebrow">Connect with Us</div>
            <h2 className="arc-section-title">Ready to modernise your supply chain?</h2>
            <p className="arc-section-sub">
              Tell us about your business and we'll walk you through the right
              ArcS tools for your workflow. We typically respond within one business day.
            </p>
            <div className="arc-contact-info">
              <div className="arc-contact-info-item">
                <div className="arc-contact-info-icon">🏢</div>
                <div>
                  <div className="arc-contact-info-label">Company</div>
                  <div className="arc-contact-info-value">Sunserk Technology Solutions</div>
                </div>
              </div>
              <div className="arc-contact-info-item">
                <div className="arc-contact-info-icon">📧</div>
                <div>
                  <div className="arc-contact-info-label">Email</div>
                  <div className="arc-contact-info-value">admin@sunserk.com</div>
                </div>
              </div>
            </div>
          </div>

          <div className="arc-form-glass">
            {submitSuccess ? (
              <div className="arc-form-success">
                <strong style={{ display:'block', marginBottom: 8 }}>✅ Message sent!</strong>
                Thank you for reaching out. Our team will be in touch within one business day.
                <br /><br />
                <button className="arc-btn-primary" onClick={() => setSubmitSuccess(false)}>
                  Send another message
                </button>
              </div>
            ) : (
              <>
                <div className="arc-form-row">
                  <div className="arc-form-field">
                    <label className="arc-form-label">Name *</label>
                    <input className="arc-form-input" type="text" placeholder="Your name"
                      value={form.name} onChange={e => handleFormChange('name', e.target.value)} />
                  </div>
                  <div className="arc-form-field">
                    <label className="arc-form-label">Phone</label>
                    <input className="arc-form-input" type="tel" placeholder="+91 98765 43210"
                      value={form.phone} onChange={e => handleFormChange('phone', e.target.value)} />
                  </div>
                </div>
                <div className="arc-form-field">
                  <label className="arc-form-label">Email Address *</label>
                  <input className="arc-form-input" type="email" placeholder="you@company.com"
                    value={form.email} onChange={e => handleFormChange('email', e.target.value)} />
                </div>
                <div className="arc-form-field">
                  <label className="arc-form-label">Message</label>
                  <textarea className="arc-form-textarea"
                    placeholder="Tell us about your business and what you're looking for..."
                    value={form.message} onChange={e => handleFormChange('message', e.target.value)} />
                </div>
                {submitError && <div className="arc-form-error">❌ {submitError}</div>}
                <button className="arc-form-submit" onClick={handleContactSubmit} disabled={isSubmitting}>
                  {isSubmitting ? 'Sending...' : 'Send Message →'}
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────── */}
      <footer className={`arc-footer ${isDark ? "footer-light" : "footer-dark"}`}>
        <div className="arc-footer-copy">
          © {new Date().getFullYear()} Sunserk Technology Solutions. All rights reserved.
        </div>
        <div className="arc-footer-brand">
          Arc <span style={{ fontSize: 9, letterSpacing: '1.5px', color: '#a8c4e0' }}>by Sunserk</span>
        </div>
      </footer>

      {/* ── Overlays ───────────────────────────────── */}
      {showLogin && <LoginModal onClose={() => setShowLogin(false)} weatherBg={currentWeather.bg} isDark={isDark} />}
      {selectedTool && (
        <ToolDetailPanel
          tool={selectedTool}
          onClose={() => setSelectedTool(null)}
          onConnectClick={scrollToContact}
          weatherBg={currentWeather.bg}
          isDark={isDark}
        />
      )}
    </div>
  )
}
