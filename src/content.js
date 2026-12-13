/*
 * Isolated-world fallback. inject.js should stop ads from loading at all; this
 * handles what slips through (new response shapes, server-side inserted ads)
 * and the anti-adblock dialog if YouTube ever shows it anyway.
 */
(() => {
  'use strict';

  const PLAYER_SEL = '#movie_player, .html5-video-player';
  const SKIP_SEL = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-slot button',
    '.ytp-ad-overlay-close-button',
  ].join(',');

  // Short separate ad streams can be seeked to the end. With server-side
  // inserted ads the <video> carries the whole programme, so seeking would skip
  // the real video; there we only fast-forward while the ad flag is set.
  const MAX_SEEKABLE_AD_SECONDS = 120;

  const saved = new WeakMap(); // video -> { muted, rate }

  function isAdShowing(player) {
    return player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting');
  }

  function skipAd(player, video) {
    if (!saved.has(video)) saved.set(video, { muted: video.muted, rate: video.playbackRate });
    video.muted = true;
    if (video.playbackRate !== 16) video.playbackRate = 16;
    const d = video.duration;
    if (Number.isFinite(d) && d > 0 && d <= MAX_SEEKABLE_AD_SECONDS && video.currentTime < d - 0.3) {
      video.currentTime = d - 0.1;
    }
    for (const btn of player.querySelectorAll(SKIP_SEL)) btn.click();
  }

  function restore(video) {
    const s = saved.get(video);
    if (!s) return;
    saved.delete(video);
    video.muted = s.muted;
    video.playbackRate = s.rate;
  }

  function removeEnforcementDialog() {
    const msg = document.querySelector('ytd-enforcement-message-view-model');
    if (!msg) return;
    (msg.closest('tp-yt-paper-dialog') || msg).remove();
    for (const b of document.querySelectorAll('tp-yt-iron-overlay-backdrop.opened')) b.remove();
    document.body && document.body.style.removeProperty('overflow');
    const v = document.querySelector('#movie_player video');
    if (v && v.paused) v.play().catch(() => {});
    console.warn('[ytab] Removed anti-adblock dialog. YouTube changed something; inject.js may need an update.');
  }

  function tick() {
    for (const player of document.querySelectorAll(PLAYER_SEL)) {
      const video = player.querySelector('video');
      if (!video) continue;
      if (isAdShowing(player)) skipAd(player, video);
      else if (saved.has(video)) restore(video);
    }
    removeEnforcementDialog();
  }

  setInterval(tick, 250);
})();
